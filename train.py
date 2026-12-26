"""Train the action-conditioned DiT (Week 2: full training).

Smoke test without any data:
    python train.py --dummy --max-steps 20

Full training on Colab (checkpoints on Drive, resumes automatically):
    python train.py --latent-dir /content/drive/MyDrive/worldforge/data/latents \
                    --ckpt-dir   /content/drive/MyDrive/worldforge/checkpoints

What Week 2 adds over the Week 1 skeleton
  * validation split by episode (5%), val loss every epoch, best.pt kept separately
  * EMA weights (what the inference engine loads), LR warm-up + cosine decay
  * sample images every few epochs: context | ground truth | predicted LEFT / RIGHT / FORWARD
  * everything resumable: model, EMA, optimiser, scheduler, AMP scaler, best score
"""
import argparse
import copy
import math
import os
import time

import numpy as np
import torch
from torch.utils.data import DataLoader

from worldforge.data import LatentSequenceDataset, RandomLatentDataset, split_episodes
from worldforge.model import GaussianDiffusion, build_model
from worldforge.utils.config import ACTION_NAMES, load_config, set_seed


# ------------------------------------------------------------------ helpers
def get_writer(log_dir):
    try:
        from torch.utils.tensorboard import SummaryWriter
        return SummaryWriter(log_dir)
    except Exception:
        return None


@torch.no_grad()
def ema_update(ema, model, decay, step):
    d = min(decay, (1 + step) / (10 + step))   # faster EMA at the start of training
    for e, p in zip(ema.parameters(), model.parameters()):
        e.lerp_(p.detach(), 1 - d)


def make_scheduler(opt, warmup, total, kind):
    def f(step):
        w = min(1.0, (step + 1) / max(1, warmup))
        if kind != "cosine":
            return w
        progress = min(1.0, max(0, step - warmup) / max(1, total - warmup))
        return w * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * progress)))   # decays to 10% of lr
    return torch.optim.lr_scheduler.LambdaLR(opt, f)


def save_ckpt(path, state):
    tmp = path + ".tmp"
    torch.save(state, tmp)
    os.replace(tmp, path)  # atomic: a Colab disconnect mid-save can't corrupt the file


@torch.no_grad()
def validate(model, diffusion, loader, device, use_amp, max_batches=50):
    """Mean diffusion loss on held-out episodes, with fixed noise so epochs are comparable."""
    model.eval()
    losses = []
    devices = [device] if device.type == "cuda" else []
    with torch.random.fork_rng(devices=devices):
        torch.manual_seed(1234)
        for i, b in enumerate(loader):
            if i >= max_batches:
                break
            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=use_amp):
                loss = diffusion.training_loss(model, b["target"].to(device), b["context"].to(device),
                                               b["action"].to(device))
            losses.append(loss.item())
    model.train()
    return float(np.mean(losses)) if losses else float("nan")


def load_vae_for_samples(cfg, device):
    try:
        from diffusers import AutoencoderKL
        return AutoencoderKL.from_pretrained(cfg["vae"]["name"]).to(device).eval()
    except Exception as e:
        print(f"(sample images disabled: could not load VAE - {e})")
        return None


@torch.no_grad()
def save_samples(ema, diffusion, vae, dataset, cfg, device, path, steps, n=4):
    """Grid, one row per held-out sample:  last context | ground truth | pred LEFT | pred RIGHT | pred FORWARD.
    The true action is marked in the file name order below. Returns the image as uint8."""
    from PIL import Image, ImageDraw

    scale = cfg["vae"]["scale"]
    idx = np.linspace(0, len(dataset) - 1, n).astype(int)
    batch = [dataset[int(i)] for i in idx]
    ctx = torch.stack([b["context"] for b in batch]).to(device)                 # (n, K, C, h, w)
    tgt = torch.stack([b["target"] for b in batch]).to(device)
    A = len(ACTION_NAMES)
    ctx_rep = ctx.repeat_interleave(A, 0)
    acts = torch.arange(A, device=device).repeat(n)
    pred = diffusion.ddim_sample(ema, ctx_rep, acts, steps=steps)               # (n*A, C, h, w)

    def dec(z):
        x = vae.decode(z.float() / scale).sample
        return ((x.clamp(-1, 1) + 1) * 127.5).round().byte().permute(0, 2, 3, 1).cpu().numpy()

    last, gt, pr = dec(ctx[:, -1]), dec(tgt), dec(pred)
    H, W = last.shape[1:3]
    up = 3
    cols = ["CONTEXT", "REAL NEXT"] + [f"PRED {a.split('_')[-1]}" for a in ACTION_NAMES]
    canvas = Image.new("RGB", (W * up * len(cols), H * up * n + 14), (20, 20, 20))
    d = ImageDraw.Draw(canvas)
    for c, name in enumerate(cols):
        d.text((c * W * up + 4, 2), name, fill=(255, 255, 0))
    for r in range(n):
        true_a = int(batch[r]["action"])
        imgs = [last[r], gt[r]] + [pr[r * A + a] for a in range(A)]
        for c, im in enumerate(imgs):
            tile = Image.fromarray(im).resize((W * up, H * up), Image.NEAREST)
            canvas.paste(tile, (c * W * up, 14 + r * H * up))
        x = (2 + true_a) * W * up
        d.rectangle([x, 14 + r * H * up, x + W * up - 1, 14 + (r + 1) * H * up - 1], outline=(0, 255, 120), width=2)
    canvas.save(path)
    return np.asarray(canvas)


# ------------------------------------------------------------------ main
def main():
    p = argparse.ArgumentParser()
    p.add_argument("--config", default=None)
    p.add_argument("--latent-dir", default=None)
    p.add_argument("--ckpt-dir", default=None)
    p.add_argument("--dummy", action="store_true", help="use random tensors instead of real data")
    p.add_argument("--max-steps", type=int, default=None, help="stop after N steps (for testing)")
    p.add_argument("--epochs", type=int, default=None)
    p.add_argument("--no-resume", action="store_true")
    p.add_argument("--no-samples", action="store_true")
    args = p.parse_args()

    cfg = load_config(args.config)
    tc, mc = cfg["train"], cfg["model"]
    set_seed(tc["seed"])
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    use_amp = device.type == "cuda"
    ckpt_dir = args.ckpt_dir or tc["ckpt_dir"]
    os.makedirs(ckpt_dir, exist_ok=True)
    K = mc["context_frames"]

    # ---- data: split by EPISODE so validation frames never leak into training ----
    if args.dummy:
        rd = dict(context_frames=K, channels=mc["latent_channels"], size=mc["latent_size"], num_actions=mc["num_actions"])
        train_ds, val_ds = RandomLatentDataset(**rd), RandomLatentDataset(length=256, **rd)
        n_train_eps = n_val_eps = 0
    else:
        latent_dir = args.latent_dir or cfg["data"]["latent_dir"]
        train_files, val_files = split_episodes(latent_dir, tc.get("val_fraction", 0.05))
        train_ds = LatentSequenceDataset(train_files, K)
        val_ds = LatentSequenceDataset(val_files, K) if val_files else None
        n_train_eps, n_val_eps = len(train_files), len(val_files)
    dl = DataLoader(train_ds, batch_size=tc["batch_size"], shuffle=True, drop_last=True,
                    num_workers=tc["num_workers"], pin_memory=use_amp, persistent_workers=tc["num_workers"] > 0)
    val_dl = DataLoader(val_ds, batch_size=tc["batch_size"], shuffle=False,
                        num_workers=0) if val_ds is not None else None
    print(f"Train: {len(train_ds)} samples ({n_train_eps} episodes) · "
          f"Val: {len(val_ds) if val_ds else 0} samples ({n_val_eps} episodes) · {len(dl)} batches/epoch")

    # ---- model ----
    model = build_model(cfg).to(device)
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    diffusion = GaussianDiffusion(cfg["diffusion"]["timesteps"], cfg["diffusion"]["schedule"]).to(device)
    print(f"Model: {sum(p.numel() for p in model.parameters()) / 1e6:.2f}M parameters on {device}")

    epochs = args.epochs or tc["epochs"]
    total_steps = epochs * len(dl)
    opt = torch.optim.AdamW(model.parameters(), lr=float(tc["lr"]), weight_decay=float(tc["weight_decay"]))
    sched = make_scheduler(opt, tc.get("warmup_steps", 500), total_steps, tc.get("lr_schedule", "cosine"))
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)
    run_name = time.strftime("%Y%m%d-%H%M%S")
    writer = get_writer(os.path.join(tc["log_dir"], run_name))
    sample_dir = os.path.join(ckpt_dir, "samples")

    start_epoch, step, best_val = 0, 0, float("inf")
    latest, best_path = os.path.join(ckpt_dir, "latest.pt"), os.path.join(ckpt_dir, "best.pt")
    if os.path.exists(latest) and not args.no_resume and not args.dummy:
        ck = torch.load(latest, map_location=device, weights_only=False)
        model.load_state_dict(ck["model"])
        ema.load_state_dict(ck.get("ema", ck["model"]))
        opt.load_state_dict(ck["opt"])
        scaler.load_state_dict(ck["scaler"])
        if "sched" in ck:
            sched.load_state_dict(ck["sched"])
        start_epoch, step, best_val = ck["epoch"] + 1, ck["step"], ck.get("best_val", float("inf"))
        print(f"Resumed from {latest} (epoch {start_epoch}, step {step}, best val {best_val:.4f})")

    def state(epoch, val):
        return {"model": model.state_dict(), "ema": ema.state_dict(), "opt": opt.state_dict(),
                "scaler": scaler.state_dict(), "sched": sched.state_dict(), "epoch": epoch, "step": step,
                "best_val": best_val, "val_loss": val, "config": cfg}

    vae = None
    want_samples = not args.no_samples and not args.dummy and val_ds is not None and tc.get("sample_every_epochs", 0) > 0
    ctx_noise = float(tc.get("context_noise", 0.0))

    # ---- loop ----
    model.train()
    t0 = time.time()
    for epoch in range(start_epoch, epochs):
        ep_losses = []
        for batch in dl:
            ctx = batch["context"].to(device, non_blocking=True)
            act = batch["action"].to(device, non_blocking=True)
            tgt = batch["target"].to(device, non_blocking=True)

            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=use_amp):
                loss = diffusion.training_loss(model, tgt, ctx, act, context_noise=ctx_noise)

            opt.zero_grad(set_to_none=True)
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), tc["grad_clip"])
            scaler.step(opt)
            scaler.update()
            sched.step()
            ema_update(ema, model, tc.get("ema_decay", 0.999), step)
            step += 1
            ep_losses.append(loss.item())

            if step % tc["log_every"] == 0 or step == 1:
                lr = sched.get_last_lr()[0]
                print(f"epoch {epoch} step {step} loss {loss.item():.4f} grad {grad_norm.item():.2f} "
                      f"lr {lr:.2e} ({time.time() - t0:.0f}s)")
                if writer:
                    writer.add_scalar("train/loss", loss.item(), step)
                    writer.add_scalar("train/grad_norm", grad_norm.item(), step)
                    writer.add_scalar("train/lr", lr, step)

            if args.max_steps and step >= args.max_steps:
                break

        # ---- end of epoch: validate (EMA), checkpoint, samples ----
        val = validate(ema, diffusion, val_dl, device, use_amp) if val_dl is not None else float("nan")
        print(f"== epoch {epoch} done: train {np.mean(ep_losses):.4f} · val (EMA) {val:.4f} · "
              f"{time.time() - t0:.0f}s")
        if writer:
            writer.add_scalar("epoch/train_loss", float(np.mean(ep_losses)), epoch)
            if not math.isnan(val):
                writer.add_scalar("epoch/val_loss", val, epoch)

        if not args.dummy:
            improved = not math.isnan(val) and val < best_val
            if improved:
                best_val = val
            if (epoch + 1) % tc["save_every_epochs"] == 0 or improved or args.max_steps:
                save_ckpt(latest, state(epoch, val))
            if improved:
                save_ckpt(best_path, state(epoch, val))
                print(f"   new best val {val:.4f} -> {best_path}")

        if want_samples and ((epoch + 1) % tc["sample_every_epochs"] == 0 or epoch == epochs - 1 or args.max_steps):
            if vae is None:
                vae = load_vae_for_samples(cfg, device)
                want_samples = vae is not None
            if vae is not None:
                os.makedirs(sample_dir, exist_ok=True)
                path = os.path.join(sample_dir, f"epoch_{epoch:03d}.png")
                img = save_samples(ema, diffusion, vae, val_ds, cfg, device, path, tc.get("sample_steps", 50))
                print(f"   samples -> {path}  (green box = the action actually taken)")
                if writer:
                    writer.add_image("samples", img, epoch, dataformats="HWC")

        if args.max_steps and step >= args.max_steps:
            print(f"Reached --max-steps {args.max_steps}.")
            return

    print(f"Training finished. Best val loss {best_val:.4f}. Use {best_path} for inference.")


if __name__ == "__main__":
    main()
