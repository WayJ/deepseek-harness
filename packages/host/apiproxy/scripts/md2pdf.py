#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
md2pdf — Convert Markdown to professionally typeset PDF.
DSH 集成版本 - 完整的 any2pdf 功能
"""

import sys
import json
import re
from io import StringIO
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, mm
from reportlab.lib.colors import HexColor
from reportlab.platypus import SimpleDocTemplate, PageBreak, Paragraph, Spacer, NextPageTemplate
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY
from reportlab.platypus.doctemplate import PageTemplate, BaseDocTemplate
from reportlab.platypus.frames import Frame
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Table, TableStyle
import platform
import os

# ==================== FONTS ====================
_PLAT = platform.system()

def _find_font(candidates):
    """Return first existing path from candidates list."""
    for c in candidates:
        path = c[0] if isinstance(c, tuple) else c
        if os.path.exists(path):
            return c
    return None

_FONT_CANDIDATES = {
    "Sans": [
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
    ],
    "SansBold": [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
    ],
    "SansIt": [
        "/System/Library/Fonts/Supplemental/Arial Italic.ttf",
        "C:/Windows/Fonts/ariali.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-Italic.ttf",
    ],
    "SansBI": [
        "/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf",
        "C:/Windows/Fonts/arialbi.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSans-BoldItalic.ttf",
    ],
    "Serif": [
        ("/System/Library/Fonts/Palatino.ttc", 0),
        "C:/Windows/Fonts/times.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSerif-Regular.ttf",
    ],
    "SerifBold": [
        ("/System/Library/Fonts/Palatino.ttc", 2),
        "C:/Windows/Fonts/timesbd.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSerif-Bold.ttf",
    ],
    "SerifIt": [
        ("/System/Library/Fonts/Palatino.ttc", 1),
        "C:/Windows/Fonts/timesi.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSerif-Italic.ttf",
    ],
    "SerifBI": [
        ("/System/Library/Fonts/Palatino.ttc", 3),
        "C:/Windows/Fonts/timesbi.ttf",
        "/usr/share/fonts/truetype/liberation2/LiberationSerif-BoldItalic.ttf",
    ],
    "CJK": [
        ("/System/Library/Fonts/Supplemental/Songti.ttc", 0),
        "C:/Windows/Fonts/simsun.ttc",
        "C:/Windows/Fonts/msyh.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    ],
    "CJKBold": [
        ("/System/Library/Fonts/Supplemental/Songti.ttc", 1),
        "C:/Windows/Fonts/simsunb.ttf",
        "C:/Windows/Fonts/msyhbd.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    ],
    "Mono": [
        ("/System/Library/Fonts/Menlo.ttc", 0),
        "C:/Windows/Fonts/consola.ttf",
        "C:/Windows/Fonts/cour.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ],
    "MonoBold": [
        ("/System/Library/Fonts/Menlo.ttc", 1),
        "C:/Windows/Fonts/consolab.ttf",
        "C:/Windows/Fonts/courbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    ],
}

_REGISTERED_TTF = set()
_BUILTIN_FONT_FALLBACKS = {
    "Sans": "Helvetica", "SansBold": "Helvetica-Bold",
    "Serif": "Times-Roman", "SerifBold": "Times-Bold",
    "Mono": "Courier", "MonoBold": "Courier-Bold",
    "CJK": "Helvetica", "CJKBold": "Helvetica-Bold",
}

def register_fonts():
    missing = []
    for name, candidates in _FONT_CANDIDATES.items():
        if name in _REGISTERED_TTF:
            continue

        spec = _find_font(candidates)
        if spec is None:
            missing.append(name)
        else:
            try:
                if isinstance(spec, tuple):
                    pdfmetrics.registerFont(TTFont(name, spec[0], subfontIndex=spec[1]))
                else:
                    pdfmetrics.registerFont(TTFont(name, spec))
                _REGISTERED_TTF.add(name)
                continue
            except Exception as e:
                missing.append(name)

        base = _BUILTIN_FONT_FALLBACKS.get(name)
        if base:
            try:
                pdfmetrics.registerFont(TTFont(name, base, "WinAnsiEncoding"))
                _REGISTERED_TTF.add(name)
            except Exception:
                pass

    # 设置字体家族
    pdfmetrics.registerFontFamily("Sans", normal="Sans", bold="SansBold",
                                  italic="SansIt", boldItalic="SansBI")
    pdfmetrics.registerFontFamily("Serif", normal="Serif", bold="SerifBold",
                                  italic="SerifIt", boldItalic="SerifBI")

# ==================== THEMES ====================
THEMES = {
    "warm-academic": {
        "canvas": "#F9F9F7",
        "canvas_sec": "#F0EEE6",
        "ink": "#181818",
        "ink_faded": "#87867F",
        "accent": "#4F46E5",
        "accent_light": "#D99A82",
        "border": "#E8E6DC",
        "watermark_rgba": (0.82, 0.80, 0.76, 0.12),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Serif",
            "body_size": 10.5,
            "body_leading": 17,
            "h1_size": 24,
            "h2_size": 18,
            "h3_size": 14,
            "heading_align": "center",
            "heading_decoration": "rules",
            "header_style": "full",
            "code_style": "bg",
            "cover_style": "centered",
            "page_decoration": "top-bar",
        }
    },
    "classic-thesis": {
        "canvas": "#FEFEFE",
        "canvas_sec": "#F5F2EB",
        "ink": "#2B2B2B",
        "ink_faded": "#7A7568",
        "accent": "#8B4513",
        "accent_light": "#A0522D",
        "border": "#D6CFC2",
        "watermark_rgba": (0.82, 0.78, 0.72, 0.10),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Serif",
            "body_size": 10.5,
            "body_leading": 17,
            "h1_size": 28,
            "h2_size": 20,
            "h3_size": 14,
            "heading_align": "center",
            "heading_decoration": "rules",
            "header_style": "full",
            "code_style": "bg",
            "cover_style": "centered",
            "page_decoration": "corner-marks",
        }
    },
    "tufte": {
        "canvas": "#FFFFF8",
        "canvas_sec": "#F7F7F0",
        "ink": "#111111",
        "ink_faded": "#999988",
        "accent": "#980000",
        "accent_light": "#C04040",
        "border": "#E0DDD0",
        "watermark_rgba": (0.88, 0.87, 0.82, 0.08),
        "layout": {
            "margins": (30, 55, 25, 25),
            "body_font": "Serif",
            "body_size": 11,
            "body_leading": 18,
            "h1_size": 24,
            "h2_size": 16,
            "h3_size": 11,
            "heading_align": "left",
            "heading_decoration": "none",
            "header_style": "none",
            "code_style": "border",
            "cover_style": "minimal",
            "page_decoration": "side-rule",
        }
    },
    "ieee-journal": {
        "canvas": "#FFFFFF",
        "canvas_sec": "#F5F5F5",
        "ink": "#000000",
        "ink_faded": "#555555",
        "accent": "#003366",
        "accent_light": "#336699",
        "border": "#CCCCCC",
        "watermark_rgba": (0.82, 0.82, 0.82, 0.08),
        "layout": {
            "margins": (20, 20, 22, 20),
            "body_font": "Serif",
            "body_size": 9.5,
            "body_leading": 14,
            "h1_size": 22,
            "h2_size": 14,
            "h3_size": 11,
            "heading_align": "left",
            "heading_decoration": "underline",
            "header_style": "minimal",
            "code_style": "border",
            "cover_style": "left-aligned",
            "page_decoration": "top-band",
        }
    },
    "elegant-book": {
        "canvas": "#FBF9F1",
        "canvas_sec": "#F0ECE0",
        "ink": "#1A1A1A",
        "ink_faded": "#6E6B5E",
        "accent": "#5B3A29",
        "accent_light": "#7D5642",
        "border": "#DDD8C8",
        "watermark_rgba": (0.85, 0.82, 0.75, 0.10),
        "layout": {
            "margins": (28, 24, 30, 28),
            "body_font": "Serif",
            "body_size": 10.5,
            "body_leading": 18,
            "h1_size": 28,
            "h2_size": 20,
            "h3_size": 14,
            "heading_align": "center",
            "heading_decoration": "dot",
            "header_style": "full",
            "code_style": "bg",
            "cover_style": "centered",
            "page_decoration": "double-rule",
        }
    },
    "chinese-red": {
        "canvas": "#FFFDF5",
        "canvas_sec": "#F8F0E0",
        "ink": "#1A1009",
        "ink_faded": "#8C7A5E",
        "accent": "#B22222",
        "accent_light": "#D44040",
        "border": "#E8DCC8",
        "watermark_rgba": (0.88, 0.82, 0.72, 0.10),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Serif",
            "body_size": 11,
            "body_leading": 18,
            "h1_size": 28,
            "h2_size": 20,
            "h3_size": 14,
            "heading_align": "center",
            "heading_decoration": "rules",
            "header_style": "full",
            "code_style": "bg",
            "cover_style": "centered",
            "page_decoration": "top-bar",
        }
    },
    "ink-wash": {
        "canvas": "#F8F6F0",
        "canvas_sec": "#EEEAE0",
        "ink": "#2C2C2C",
        "ink_faded": "#8A8A80",
        "accent": "#404040",
        "accent_light": "#666660",
        "border": "#D8D4C8",
        "watermark_rgba": (0.80, 0.80, 0.76, 0.10),
        "layout": {
            "margins": (30, 30, 30, 28),
            "body_font": "Serif",
            "body_size": 10.5,
            "body_leading": 18,
            "h1_size": 24,
            "h2_size": 16,
            "h3_size": 11,
            "heading_align": "center",
            "heading_decoration": "dot",
            "header_style": "none",
            "code_style": "border",
            "cover_style": "minimal",
            "page_decoration": "none",
        }
    },
    "github-light": {
        "canvas": "#FFFFFF",
        "canvas_sec": "#F6F8FA",
        "ink": "#1F2328",
        "ink_faded": "#656D76",
        "accent": "#0969DA",
        "accent_light": "#218BFF",
        "border": "#D0D7DE",
        "watermark_rgba": (0.80, 0.82, 0.85, 0.08),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Sans",
            "body_size": 10,
            "body_leading": 16.5,
            "h1_size": 26,
            "h2_size": 18,
            "h3_size": 14,
            "heading_align": "left",
            "heading_decoration": "none",
            "header_style": "minimal",
            "code_style": "bg",
            "cover_style": "left-aligned",
            "page_decoration": "left-stripe",
        }
    },
    "nord-frost": {
        "canvas": "#ECEFF4",
        "canvas_sec": "#E5E9F0",
        "ink": "#2E3440",
        "ink_faded": "#4C566A",
        "accent": "#5E81AC",
        "accent_light": "#81A1C1",
        "border": "#D8DEE9",
        "watermark_rgba": (0.74, 0.78, 0.85, 0.10),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Sans",
            "body_size": 10,
            "body_leading": 16,
            "h1_size": 24,
            "h2_size": 18,
            "h3_size": 14,
            "heading_align": "left",
            "heading_decoration": "underline",
            "header_style": "minimal",
            "code_style": "border",
            "cover_style": "left-aligned",
            "page_decoration": "left-stripe",
        }
    },
    "ocean-breeze": {
        "canvas": "#F0F7F4",
        "canvas_sec": "#E0EDE8",
        "ink": "#1A2E35",
        "ink_faded": "#5A7D7C",
        "accent": "#2A9D8F",
        "accent_light": "#64CCBF",
        "border": "#C8DDD6",
        "watermark_rgba": (0.75, 0.85, 0.80, 0.10),
        "layout": {
            "margins": (20, 20, 25, 20),
            "body_font": "Sans",
            "body_size": 10.5,
            "body_leading": 17,
            "h1_size": 26,
            "h2_size": 18,
            "h3_size": 14,
            "heading_align": "left",
            "heading_decoration": "underline",
            "header_style": "full",
            "code_style": "bg",
            "cover_style": "centered",
            "page_decoration": "top-bar",
        }
    },
}

def load_theme(name):
    if name in THEMES:
        return THEMES[name]
    else:
        return THEMES["github-light"]

def esc(text):
    """Escape HTML special characters"""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def _is_cjk(char):
    """Check if character is CJK"""
    return '\u4e00' <= char <= '\u9fff' or '\u3040' <= char <= '\u309f' or '\u30a0' <= char <= '\u30ff'

def _font_wrap(text):
    """Wrap text in appropriate font"""
    if any(_is_cjk(c) for c in text):
        return f"<font name='CJK'>{text}</font>"
    return text

def md_inline(text, accent_hex="#0969DA"):
    """Process inline markdown"""
    text = esc(text)

    # Code
    text = re.sub(r'\`([^\`]+)\`', r'<font name="Mono" face="Courier">\1</font>', text)

    # Bold
    text = re.sub(r'\*\*([^\*]+)\*\*', r'<b>\1</b>', text)

    # Italic
    text = re.sub(r'\*([^\*]+)\*', r'<i>\1</i>', text)

    return text

class PDFBuilder:
    def __init__(self, config):
        self.cfg = config
        self.T = load_theme(config.get("theme", "github-light"))
        self.L = self.T["layout"]
        self.page_w, self.page_h = A4
        lm, rm, tm, bm = self.L["margins"]
        self.lm, self.rm, self.tm, self.bm = lm * mm, rm * mm, tm * mm, bm * mm
        self.body_w = self.page_w - self.lm - self.rm
        self.body_h = self.page_h - self.tm - self.bm
        self.ST = self._build_styles()

    def _build_styles(self):
        """Build paragraph styles"""
        T = self.T
        L = self.L
        bf = L["body_font"]
        bs, bl = L["body_size"], L["body_leading"]
        h_align = TA_CENTER if L["heading_align"] == "center" else TA_LEFT

        styles = {}

        # Body style
        styles['body'] = ParagraphStyle(
            'Body',
            fontName=bf,
            fontSize=bs,
            leading=bl,
            textColor=T["ink"],
            alignment=TA_JUSTIFY,
            spaceBefore=2,
            spaceAfter=4,
        )

        # Code style
        styles['code'] = ParagraphStyle(
            'Code',
            fontName="Mono",
            fontSize=max(7, bs - 2),
            leading=max(10, bl - 4),
            textColor=HexColor("#3D3D3A"),
            alignment=TA_LEFT,
            spaceBefore=4,
            spaceAfter=4,
            leftIndent=8,
            rightIndent=8,
            backColor=T["canvas_sec"],
            borderColor=T["border"],
            borderWidth=0.5,
            borderPadding=6,
        )

        # H1 style
        styles['h1'] = ParagraphStyle(
            'H1',
            fontName=bf,
            fontSize=L["h1_size"],
            leading=L["h1_size"] * 1.3,
            textColor=T["accent"],
            alignment=h_align,
            spaceBefore=12,
            spaceAfter=8,
        )

        # H2 style
        styles['h2'] = ParagraphStyle(
            'H2',
            fontName=bf,
            fontSize=L["h2_size"],
            leading=L["h2_size"] * 1.3,
            textColor=T["accent"],
            alignment=h_align,
            spaceBefore=10,
            spaceAfter=6,
        )

        # H3 style
        styles['h3'] = ParagraphStyle(
            'H3',
            fontName=bf,
            fontSize=L["h3_size"],
            leading=L["h3_size"] * 1.3,
            textColor=T["ink"],
            alignment=h_align,
            spaceBefore=8,
            spaceAfter=4,
        )

        return styles

    def _draw_background(self, canvas):
        """Draw page background"""
        canvas.setFillColor(self.T["canvas"])
        canvas.rect(0, 0, self.page_w, self.page_h, fill=1, stroke=0)

    def _draw_page_decorations(self, canvas, doc):
        """Draw page decorations"""
        self._draw_background(canvas)
        T = self.T

        # Page decoration
        deco = self.L.get("page_decoration", "none")
        if deco == "left-stripe":
            canvas.setFillColor(T["accent"])
            canvas.rect(0, 0, 5 * mm, self.page_h, fill=1, stroke=0)
        elif deco == "top-bar":
            canvas.setFillColor(T["accent"])
            canvas.rect(0, self.page_h - 2.5 * mm, self.page_w, 2.5 * mm, fill=1, stroke=0)
        elif deco == "top-band":
            canvas.setFillColor(T["accent"])
            canvas.rect(0, self.page_h - 3 * mm, self.page_w, 3 * mm, fill=1, stroke=0)

        # Watermark
        watermark = self.cfg.get("watermark", "")
        if watermark:
            canvas.setFont("CJK", 52)
            canvas.setFillColorRGB(*T["watermark_rgba"])
            canvas.translate(self.page_w / 2, self.page_h / 2)
            canvas.rotate(45)
            canvas.drawCentredString(0, 0, watermark)
            canvas.rotate(-45)
            canvas.translate(-self.page_w / 2, -self.page_h / 2)

        # Footer
        canvas.setStrokeColor(T["border"])
        canvas.line(self.lm, self.bm - 8 * mm, self.page_w - self.rm, self.bm - 8 * mm)

        canvas.setFillColor(T["accent"])
        canvas.setFont("Serif", 9)
        canvas.drawCentredString(self.page_w / 2, self.bm - 16 * mm, f"— {canvas.getPageNumber()} —")

        author = self.cfg.get("author", "")
        if author:
            canvas.setFillColor(T["ink_faded"])
            canvas.setFont("Sans", 8)
            canvas.drawString(self.lm, self.bm - 16 * mm, author)

    def _draw_cover_page(self, canvas, doc):
        """Draw cover page"""
        canvas.saveState()
        self._draw_background(canvas)
        T = self.T
        cx = self.page_w / 2
        title_y = self.page_h * 0.62

        # Title
        title = self.cfg.get("title", "Document")
        canvas.setFillColor(T["ink"])
        canvas.setFont("CJK" if any(_is_cjk(c) for c in title) else "Serif", 38)
        canvas.drawCentredString(cx, title_y, title)

        # Decorative line
        rule_y = title_y - 52
        canvas.setStrokeColor(T["accent"])
        canvas.setLineWidth(1.5)
        canvas.line(cx - 17 * mm, rule_y, cx + 17 * mm, rule_y)

        # Bottom line
        canvas.setStrokeColor(T["border"])
        canvas.setLineWidth(0.5)
        canvas.line(self.lm + 20 * mm, 52 * mm, self.page_w - self.rm - 20 * mm, 52 * mm)

        # Author
        author = self.cfg.get("author", "")
        if author:
            canvas.setFillColor(T["ink_faded"])
            canvas.setFont("CJK" if any(_is_cjk(c) for c in author) else "Sans", 10)
            canvas.drawCentredString(cx, 38 * mm, author)

        # Date
        from datetime import date
        dt = self.cfg.get("date", str(date.today()))
        canvas.setFillColor(T["ink_faded"])
        canvas.setFont("Sans", 9)
        canvas.drawCentredString(cx, 28 * mm, dt)

        # Top accent
        canvas.setFillColor(T["accent"])
        canvas.rect(0, 0, self.page_w, 3 * mm, fill=1, stroke=0)

        canvas.restoreState()

    def _parse_markdown(self, md_text):
        """Parse markdown to story elements"""
        story = []
        toc = []
        lines = md_text.split('\n')
        i = 0
        in_code = False
        code_buf = []

        while i < len(lines):
            line = lines[i]
            stripped = line.strip()

            # Code blocks
            if stripped.startswith('```'):
                if in_code:
                    # End code block
                    code_content = '\n'.join(code_buf)
                    if code_content.strip():
                        para = Paragraph(esc(code_content), self.ST['code'])
                        story.append(para)
                    code_buf = []
                    in_code = False
                else:
                    in_code = True
                i += 1
                continue

            if in_code:
                code_buf.append(line)
                i += 1
                continue

            # Headers
            if stripped.startswith('# '):
                title = stripped[2:].strip()
                idx = len(toc)
                story.append(PageBreak())
                story.append(Paragraph(f'<a name="toc_{idx}"/>{_font_wrap(md_inline(title))}', self.ST['h1']))
                toc.append(('h1', title, idx))
                i += 1
                continue

            if stripped.startswith('## '):
                title = stripped[3:].strip()
                idx = len(toc)
                story.append(Spacer(1, 4 * mm))
                story.append(Paragraph(f'<a name="toc_{idx}"/>{_font_wrap(md_inline(title))}', self.ST['h2']))
                toc.append(('h2', title, idx))
                i += 1
                continue

            if stripped.startswith('### '):
                title = stripped[4:].strip()
                idx = len(toc)
                story.append(Spacer(1, 2 * mm))
                story.append(Paragraph(f'<a name="toc_{idx}"/>{_font_wrap(md_inline(title))}', self.ST['h3']))
                toc.append(('h3', title, idx))
                i += 1
                continue

            # Regular text
            if stripped:
                # 保持原始缩进和格式，只对stripped行进行markdown处理
                original_line = line.rstrip()
                text = _font_wrap(md_inline(original_line))
                para = Paragraph(text, self.ST['body'])
                story.append(para)
            else:
                story.append(Spacer(1, 2 * mm))

            i += 1

        return story, toc

    def _build_toc(self, toc):
        """Build table of contents"""
        story = [Spacer(1, 15 * mm)]

        for level, title, idx in toc:
            style = self.ST['h2'] if level == 'h1' else self.ST['h3']
            linked = f"<a href='#toc_{idx}'>{_font_wrap(esc(title))}</a>"
            story.append(Paragraph(linked, style))
            story.append(Spacer(1, 2 * mm))

        return story

    def build(self, md_text, output_path):
        """Build PDF"""
        register_fonts()

        story_content, toc = self._parse_markdown(md_text)

        # Create frames
        body_frame = Frame(self.lm, self.bm, self.body_w, self.body_h, id='body')
        full_frame = Frame(0, 0, self.page_w, self.page_h)

        # Create document
        doc = BaseDocTemplate(
            output_path,
            pagesize=(self.page_w, self.page_h),
            leftMargin=self.lm,
            rightMargin=self.rm,
            topMargin=self.tm,
            bottomMargin=self.bm
        )

        # Create templates
        templates = [
            PageTemplate(id='normal', frames=[body_frame], onPage=self._draw_page_decorations),
        ]

        story = []
        has_toc = self.cfg.get("toc", True) and toc

        # Cover page
        if self.cfg.get("cover", True):
            templates.insert(0, PageTemplate(id='cover', frames=[full_frame], onPage=self._draw_cover_page))
            story.append(Spacer(1, 0.1 * cm))  # Use a small spacer instead of full page height

            if has_toc:
                templates.append(PageTemplate(id='toc', frames=[body_frame], onPage=self._draw_page_decorations))
                story.append(NextPageTemplate('toc'))
                story.append(PageBreak())
            else:
                story.append(NextPageTemplate('normal'))
                story.append(PageBreak())
        elif has_toc:
            templates.append(PageTemplate(id='toc', frames=[body_frame], onPage=self._draw_page_decorations))
            story.append(NextPageTemplate('toc'))
            story.append(PageBreak())

        # TOC
        if has_toc:
            story.extend(self._build_toc(toc))
            story.append(NextPageTemplate('normal'))
            story.append(PageBreak())

        # Content
        story.extend(story_content)

        doc.addPageTemplates(templates)
        doc.build(story)

def main():
    if len(sys.argv) != 2:
        print(json.dumps({'error': 'Missing options file argument'}))
        sys.exit(1)

    try:
        # 从文件中读取JSON配置
        with open(sys.argv[1], 'r', encoding='utf-8') as f:
            options = json.load(f)

        builder = PDFBuilder(options)
        builder.build(options['markdown'], options['output'])
        print(json.dumps({'success': True, 'output': options['output']}))
    except Exception as e:
        print(json.dumps({'error': str(e)}))
        sys.exit(1)

if __name__ == '__main__':
    main()