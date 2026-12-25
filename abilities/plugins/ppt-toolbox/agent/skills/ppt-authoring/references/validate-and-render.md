# Validate and visually render

Always run the delivery check after any write; render when LibreOffice is available.

```bash
python3 "$SKILL_DIR/../ppt-master/scripts/pptx_delivery_check.py" out.pptx
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_render.py" out.pptx --out render --dpi 120
python3 "$SKILL_DIR/../ppt-master/scripts/ppt_render.py" out.pptx --out render --slides 1,3-5 --keep-pdf
```

- `pptx_delivery_check.py` is owned by `ppt-master`; it checks package/OPC integrity, relationships, content types, slide structure (`p:sld` root, child order, duplicate `cSld`, shape ids when no timing), transition and animation structure, media, fonts and hidden slides. Exit code is non-zero when errors exist.
- `ppt_render.py` (owned by `ppt-master`) needs LibreOffice (`soffice`) and `pdftoppm` (poppler) or `mutool`; check availability first with `ppt-master/scripts/ppt_doctor.py`. If missing, skip rendering and say so; do not claim visual verification.
- **Look at the rendered PNGs** (use the image view tool): check font fallback/CJK glyphs, text overflow, image crops, overlapping shapes, chart labels and margins.
- Do not strip animations or rewrite `timing` XML just to silence a check unless the user wants them removed; animation/transition patches belong to `../ppt-master/scripts/pptx_motion_patch.py`.
