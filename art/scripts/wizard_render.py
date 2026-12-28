"""Wizard look-dev renders: reference sheet, expression strip and the site fallback image."""
import math
import os

import bpy
import numpy as np

import wizard_common as wc

EXPRESSIONS = [("neutral", {}), ("blink", {"blink_L": 1, "blink_R": 1}), ("smile", {"smile": 1}),
               ("mouth_open", {"mouth_open": 1}), ("brow_raise", {"brow_raise": 1}),
               ("happy", {"smile": 1, "brow_raise": 0.6, "mouth_open": 0.35})]


def set_keys(head, values):
    for kb in head.data.shape_keys.key_blocks[1:]:
        kb.value = values.get(kb.name, 0.0)


def rest_pose(arm):
    """Mute clips and show the Idle start pose (the clips are NLA tracks)."""
    ad = arm.animation_data
    for tr in ad.nla_tracks:
        tr.mute = tr.name != "Idle"
        tr.is_solo = False
    bpy.context.scene.frame_set(0)


def label_bar(w, h=0):
    return np.ones((h, w, 3), np.float32)


def look(scene, desk):
    """Look-dev sheet of the bind pose (gitignored art/renders/_preview/wizard-look.png)."""
    out = wc.repo("art", "renders", "_preview")
    os.makedirs(out, exist_ok=True)
    tmp = os.path.join(out, "_tmp.png")
    cam = wc.studio(scene, res=(480, 645), samples=12)
    tiles = []
    for yaw in (0, 180):
        wc.aim_camera(cam, yaw, target=(0, 0, 0.55), dist=4.2, height=0.75, ortho=1.32)
        tiles.append(wc.render_to_array(scene, tmp))
    scene.render.resolution_x = 645
    for vals in ({}, {"blink_L": 1, "blink_R": 1}, {"smile": 1}):
        set_keys(desk["head"], vals)
        wc.aim_camera(cam, 12, target=(0, -0.05, 0.56), dist=3.0, height=0.6, ortho=0.56)
        tiles.append(wc.render_to_array(scene, tmp))
    wc.save_array(np.concatenate(tiles, axis=1), os.path.join(out, "wizard-look.png"))
    os.remove(tmp)


def render_all(scene, arm, desk, props, quick=False):
    head = desk["head"]
    key = head.data.shape_keys
    if key.animation_data:
        for tr in key.animation_data.nla_tracks:
            tr.mute = True
    rest_pose(arm)
    out_dir = wc.repo("art", "renders")
    os.makedirs(out_dir, exist_ok=True)
    tmp = os.path.join(out_dir, "_tmp_wizard.png")
    samples = 16 if quick else 64
    cam = wc.studio(scene, res=(480, 645), samples=samples)

    views = []
    for yaw in (0, 90, 180, 40):  # front, side (his left), back, three-quarter
        wc.aim_camera(cam, yaw, target=(0, 0, 0.5), dist=4.2, height=0.75, ortho=1.32)
        views.append(wc.render_to_array(scene, tmp))
    sheet_top = np.concatenate(views, axis=1)

    scene.render.resolution_x, scene.render.resolution_y = 430, 430
    faces = []
    for _name, vals in EXPRESSIONS:
        set_keys(head, vals)
        wc.aim_camera(cam, 12, target=(0, -0.05, 0.56), dist=3.0, height=0.6, ortho=0.5)
        faces.append(wc.render_to_array(scene, tmp))
    set_keys(head, {})
    strip = np.concatenate(faces, axis=1)
    w = sheet_top.shape[1]
    # scale the expression strip to the sheet width (nearest, integer friendly)
    ys = (np.arange(int(strip.shape[0] * w / strip.shape[1])) * strip.shape[1] / w).astype(int)
    xs = (np.arange(w) * strip.shape[1] / w).astype(int)
    strip = strip[ys][:, xs]
    sheet = np.concatenate([sheet_top, strip], axis=0)
    wc.save_array(sheet, os.path.join(out_dir, "wizard-sheet.png"))
    if quick:
        os.remove(tmp)
        return

    # site fallback: three-quarter hero, white background, 1000 px wide
    scene.render.resolution_x, scene.render.resolution_y = 1000, 1200
    scene.cycles.samples = 96
    set_keys(head, {"smile": 0.6})
    wc.aim_camera(cam, 25, target=(0, 0, 0.5), dist=4.2, height=0.8, ortho=1.3)
    hero = wc.render_to_array(scene, tmp)
    set_keys(head, {})
    fb = wc.repo("public", "images", "fallback")
    os.makedirs(fb, exist_ok=True)
    wc.save_array(hero, os.path.join(fb, "wizard-hero.webp"), fmt="WEBP", quality=88)
    wc.save_array(hero, os.path.join(out_dir, "wizard-hero.png"))
    os.remove(tmp)
