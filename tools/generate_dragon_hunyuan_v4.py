"""Frosty v3 shape: Hunyuan3D-2mini from the style reference cut-out (shape only).

Owner decision 2026-12-06: the v3 SHAPE may derive from the Dreamstime reference image; its
colours and texture are never used. Input from tools/prep_frosty_v3_ref.py. Loads the weights
once, then writes one raw mesh per seed to tools/ref (gitignored).

    tools/hy3d-venv/Scripts/python.exe tools/generate_dragon_hunyuan_v4.py [octree] [steps] [faces] [seed ...]
    tools/hy3d-venv/Scripts/python.exe tools/generate_dragon_hunyuan_v4.py --seed 21   # the build's seed only
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

import torch
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "tools" / "ref" / "frosty-v3-ref-rgba.png"

ARGV = sys.argv[1:]
SEED_FLAG = []
if "--seed" in ARGV:                # --seed N [N ...]: only these seeds, default octree/steps/faces
    i = ARGV.index("--seed")
    SEED_FLAG = [int(v) for v in ARGV[i + 1:]]
    ARGV = ARGV[:i]
OCTREE = int(ARGV[0]) if len(ARGV) > 0 else 512
STEPS = int(ARGV[1]) if len(ARGV) > 1 else 50
FACES = int(ARGV[2]) if len(ARGV) > 2 else 200_000
SEEDS = SEED_FLAG or [int(v) for v in ARGV[3:]] or [7, 21, 1234]


def main() -> int:
    from hy3dgen.shapegen import (
        DegenerateFaceRemover,
        FaceReducer,
        FloaterRemover,
        Hunyuan3DDiTFlowMatchingPipeline,
    )

    image = Image.open(REF).convert("RGBA")
    print("IMG", image.size, flush=True)
    t0 = time.time()
    pipeline = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
        "tencent/Hunyuan3D-2mini",
        subfolder="hunyuan3d-dit-v2-mini",
    )
    print(f"PIPELINE_READY {time.time() - t0:.0f}s", flush=True)
    for seed in SEEDS:
        t1 = time.time()
        out = ROOT / "tools" / "ref" / f"frosty-hunyuan-raw-s{seed}.glb"
        gen = torch.Generator(device="cuda").manual_seed(seed)
        mesh = pipeline(
            image=image,
            num_inference_steps=STEPS,
            octree_resolution=OCTREE,
            guidance_scale=5.5,
            generator=gen,
            num_chunks=20000,
        )[0]
        print(f"SHAPE_OK seed={seed} verts={len(mesh.vertices)} faces={len(mesh.faces)}", flush=True)
        mesh = FloaterRemover()(mesh)
        mesh = DegenerateFaceRemover()(mesh)
        mesh = FaceReducer()(mesh, max_facenum=FACES)
        mesh.export(str(out))
        print(f"EXPORTED seed={seed} {out.name} faces={len(mesh.faces)} {time.time() - t1:.0f}s", flush=True)
    print(f"TOTAL {time.time() - t0:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
