use std::{borrow::Cow, collections::HashMap, ops::Range, sync::Arc};

use krilla::{
    color::rgb,
    geom::{PathBuilder, Point, Rect},
    page::PageSettings,
    paint::{Fill, Stroke, StrokeDash},
    surface::Surface,
    text::{Font, GlyphId, KrillaGlyph},
    Document,
};
use parley::{
    layout::{Cluster, Run},
    style::{FontFamily, FontWeight, LineHeight, OverflowWrap, StyleProperty},
    FontContext, Layout, LayoutContext,
};

use crate::error::AppError;

const FONTS: &[&[u8]] = &[
    include_bytes!("fonts/NotoSans-Regular.ttf"),
    include_bytes!("fonts/NotoSans-Bold.ttf"),
    include_bytes!("fonts/NotoSansArabic-Regular.ttf"),
    include_bytes!("fonts/NotoSansArabic-Bold.ttf"),
    include_bytes!("fonts/NotoSansDevanagari-Regular.ttf"),
    include_bytes!("fonts/NotoSansDevanagari-Bold.ttf"),
];

#[derive(Clone, Copy)]
pub(super) struct PdfColor(pub f32, pub f32, pub f32);

impl PdfColor {
    fn rgb(self) -> rgb::Color {
        rgb::Color::new(
            (self.0 * 255.0).round() as u8,
            (self.1 * 255.0).round() as u8,
            (self.2 * 255.0).round() as u8,
        )
    }
}

#[derive(Clone, Copy)]
pub(super) enum PdfFont {
    Regular,
    Bold,
}

pub(super) struct PdfDocument {
    document: Document,
    text: TextLayout,
}

pub(super) struct PdfPage<'a> {
    surface: Surface<'a>,
    text: &'a mut TextLayout,
}

struct TextLayout {
    rtl: bool,
    fonts: FontContext,
    layout: LayoutContext<()>,
    pdf_fonts: HashMap<u64, Font>,
}

pub(super) struct PdfText {
    right_edge: Option<f32>,
    text: String,
    layout: Layout<()>,
}

pub(super) struct PdfWrappedText {
    text: PdfText,
    full_lines: usize,
    ellipsis: Option<PdfText>,
}

impl PdfText {
    pub fn lines(&self) -> usize {
        self.layout.len()
    }

    pub fn line_height(&self, index: usize) -> f32 {
        self.layout.get(index).unwrap().metrics().line_height
    }

    fn line_box_height(&self, index: usize) -> f32 {
        let line = self.layout.get(index).unwrap();
        let metrics = line.metrics();
        metrics.max_coord - metrics.min_coord
    }
}

impl PdfWrappedText {
    fn lines(&self) -> impl Iterator<Item = (&PdfText, usize)> {
        (0..self.full_lines)
            .map(|index| (&self.text, index))
            .chain(self.ellipsis.iter().map(|text| (text, 0)))
    }

    pub fn height(&self, gap: f32) -> f32 {
        self.lines()
            .enumerate()
            .map(|(index, (text, line))| {
                text.line_box_height(line) + if index > 0 { gap } else { 0.0 }
            })
            .sum()
    }
}

impl PdfDocument {
    pub fn new(rtl: bool) -> Result<Self, AppError> {
        let mut fonts = FontContext::new();
        let mut pdf_fonts = HashMap::new();
        for &bytes in FONTS {
            let data = parley::fontique::Blob::new(Arc::new(bytes));
            let id = data.id();
            let font = Font::new(bytes.into(), 0)
                .ok_or_else(|| AppError::State("could not load a bundled PDF font".into()))?;
            if fonts.collection.register_fonts(data, None).is_empty() {
                return Err(AppError::State(
                    "could not register a bundled PDF font".into(),
                ));
            }
            pdf_fonts.insert(id, font);
        }
        Ok(Self {
            document: Document::new(),
            text: TextLayout {
                rtl,
                fonts,
                layout: LayoutContext::new(),
                pdf_fonts,
            },
        })
    }

    pub fn add_page(&mut self, width: f32, height: f32, draw: impl FnOnce(&mut PdfPage<'_>)) {
        let mut page = self
            .document
            .start_page_with(PageSettings::from_wh(width, height).expect("fixed PDF page size"));
        draw(&mut PdfPage {
            surface: page.surface(),
            text: &mut self.text,
        });
    }

    pub fn into_bytes(self) -> Result<Vec<u8>, AppError> {
        self.document
            .finish()
            .map_err(|error| AppError::State(format!("could not create PDF: {error}")))
    }
}

impl TextLayout {
    fn shape(&mut self, text: String, font: PdfFont, size: f32, width: Option<f32>) -> PdfText {
        // Composed Arabic lines can begin with an isolated time, number
        // or name. Keep those lines RTL while letting standalone user text
        // pick its own paragraph direction (including where the ellipsis goes).
        let composed = text.contains(['\u{2066}', '\u{2067}', '\u{2068}']);
        let text = if self.rtl && composed && !text.starts_with('\u{200f}') {
            format!("\u{200f}{text}")
        } else {
            text
        };
        let mut builder = self
            .layout
            .ranged_builder(&mut self.fonts, &text, 1.0, false);
        builder.push_default(StyleProperty::FontFamily(FontFamily::Source(
            Cow::Borrowed("Noto Sans, Noto Sans Arabic, Noto Sans Devanagari"),
        )));
        builder.push_default(StyleProperty::FontSize(size));
        builder.push_default(StyleProperty::OverflowWrap(OverflowWrap::Anywhere));
        builder.push_default(StyleProperty::FontWeight(match font {
            PdfFont::Regular => FontWeight::NORMAL,
            PdfFont::Bold => FontWeight::BOLD,
        }));
        builder.push_default(StyleProperty::LineHeight(LineHeight::FontSizeRelative(
            1.35,
        )));
        let mut layout = builder.build(&text);
        layout.break_all_lines(width);
        PdfText {
            text,
            layout,
            right_edge: width.filter(|_| self.rtl),
        }
    }
}

impl PdfPage<'_> {
    pub fn draw_rect(
        &mut self,
        x: f32,
        top: f32,
        width: f32,
        height: f32,
        fill: Option<PdfColor>,
        stroke: Option<PdfColor>,
        line_width: f32,
    ) {
        let mut path = PathBuilder::new();
        if let Some(rect) = Rect::from_xywh(x, top, width, height) {
            path.push_rect(rect);
        }
        self.draw_path(path, fill, stroke, line_width, None);
    }

    pub fn draw_line(
        &mut self,
        from_x: f32,
        from_top: f32,
        to_x: f32,
        to_top: f32,
        color: PdfColor,
        line_width: f32,
        dashes: Option<&[f32]>,
    ) {
        let mut path = PathBuilder::new();
        path.move_to(from_x, from_top);
        path.line_to(to_x, to_top);
        self.draw_path(path, None, Some(color), line_width, dashes);
    }

    pub fn draw_diamond(&mut self, x: f32, top: f32, radius: f32, color: PdfColor) {
        let mut path = PathBuilder::new();
        path.move_to(x, top - radius);
        path.line_to(x + radius, top);
        path.line_to(x, top + radius);
        path.line_to(x - radius, top);
        path.close();
        self.draw_path(path, Some(color), None, 0.0, None);
    }

    fn draw_path(
        &mut self,
        path: PathBuilder,
        fill: Option<PdfColor>,
        stroke: Option<PdfColor>,
        line_width: f32,
        dashes: Option<&[f32]>,
    ) {
        if let Some(path) = path.finish() {
            self.set_fill(fill);
            self.surface.set_stroke(stroke.map(|color| Stroke {
                paint: color.rgb().into(),
                width: line_width,
                dash: dashes.map(|array| StrokeDash {
                    array: array.to_vec(),
                    offset: 0.0,
                }),
                ..Stroke::default()
            }));
            self.surface.draw_path(&path);
        }
    }

    /// Fit a single heading inside its column. Long free-form values use
    /// the same cluster-safe truncation as table and board cells.
    pub fn draw_label(
        &mut self,
        x: f32,
        top: f32,
        width: f32,
        font: PdfFont,
        size: f32,
        color: PdfColor,
        text: &str,
    ) {
        let value = normalize_text(text).replace('\n', " ");
        let mut label = self.text.shape(value.clone(), font, size, None);
        if label.layout.width() > width {
            let fitted = (size * width / label.layout.width()).max(size.min(7.5));
            label = self.text.shape(value.clone(), font, fitted, None);
            if label.layout.width() > width + 0.01 {
                self.draw_wrapped_text(x, top, width, font, fitted, color, &value, 1);
                return;
            }
        }
        label.right_edge = self.text.rtl.then_some(width);
        self.draw_text_line(x, top, color, &label, 0);
    }

    pub fn layout_text(&mut self, text: &str, width: f32, font: PdfFont, size: f32) -> PdfText {
        self.text
            .shape(normalize_text(text), font, size, Some(width))
    }

    pub fn draw_wrapped_text(
        &mut self,
        x: f32,
        mut top: f32,
        width: f32,
        font: PdfFont,
        size: f32,
        color: PdfColor,
        text: &str,
        max_lines: usize,
    ) -> f32 {
        let wrapped = self.layout_wrapped_text(text, width, font, size, max_lines);
        let start = top;
        for (text, index) in wrapped.lines() {
            self.draw_text_line(x, top, color, text, index);
            top += text.line_height(index);
        }
        top - start
    }

    pub fn layout_wrapped_text(
        &mut self,
        text: &str,
        width: f32,
        font: PdfFont,
        size: f32,
        max_lines: usize,
    ) -> PdfWrappedText {
        let text = self.layout_text(text, width, font, size);
        let visible_lines = text.lines().min(max_lines);
        let truncated = visible_lines > 0 && visible_lines < text.lines();
        let ellipsis = truncated.then(|| {
            let mut last_line = self.with_ellipsis(&text, visible_lines - 1, width, font, size);
            last_line.right_edge = text.right_edge;
            last_line
        });
        PdfWrappedText {
            text,
            full_lines: visible_lines - usize::from(truncated),
            ellipsis,
        }
    }

    pub fn draw_measured_text(
        &mut self,
        x: f32,
        mut top: f32,
        color: PdfColor,
        text: &PdfWrappedText,
        gap: f32,
    ) {
        for (text, index) in text.lines() {
            self.draw_text_line(x, top, color, text, index);
            top += text.line_box_height(index) + gap;
        }
    }

    fn with_ellipsis(
        &mut self,
        text: &PdfText,
        index: usize,
        width: f32,
        font: PdfFont,
        size: f32,
    ) -> PdfText {
        let line = text.layout.get(index).unwrap();
        let range = line.text_range();
        let mut ends = vec![range.end];
        for run in line.runs() {
            ends.extend(glyph_clusters(&run).map(|(_, range)| range.start));
        }
        ends.sort_unstable_by(|a, b| b.cmp(a));
        for end in ends {
            let shortened = format!("{}…", text.text[range.start..end].trim_end());
            let shortened = self.text.shape(shortened, font, size, None);
            if shortened.layout.width() <= width {
                return shortened;
            }
        }
        self.text.shape("…".into(), font, size, None)
    }

    pub fn draw_text_line(
        &mut self,
        mut x: f32,
        top: f32,
        color: PdfColor,
        text: &PdfText,
        index: usize,
    ) {
        let line = text.layout.get(index).expect("laid out PDF text line");
        let metrics = line.metrics();
        // Anchor each visual line independently. Parley already orders its
        // runs, so flipping the canvas would also reverse glyphs and dates.
        if let Some(width) = text.right_edge {
            x += (width - metrics.advance).max(0.0);
        }
        let y = top + metrics.baseline - metrics.min_coord;
        self.set_fill(Some(color));
        self.surface.set_stroke(None);

        // Parley positions runs and clusters in visual order. Pass the original logical
        // byte ranges to Krilla so it can also emit searchable Unicode mappings.
        for run in line.runs() {
            let font = self.text.pdf_fonts[&run.font().data.id()].clone();
            let size = run.font_size();
            let origin = x;
            let mut glyphs = Vec::new();
            for (cluster, range) in glyph_clusters(&run) {
                // Directional marks have already done their work in Parley.
                // Emitting their zero-width glyphs can give a shared space glyph
                // the wrong Unicode mapping in readers that ignore ActualText.
                if cluster.is_hard_line_break()
                    || text.text[range.clone()]
                        .chars()
                        .all(|c| matches!(c, '\u{200e}' | '\u{200f}' | '\u{2066}'..='\u{2069}'))
                {
                    continue;
                }
                for glyph in cluster.glyphs() {
                    glyphs.push(KrillaGlyph::new(
                        GlyphId::new(glyph.id.into()),
                        glyph.advance / size,
                        glyph.x / size,
                        glyph.y / size,
                        0.0,
                        range.clone(),
                        None,
                    ));
                    x += glyph.advance;
                }
            }
            if !glyphs.is_empty() {
                self.surface.draw_glyphs(
                    Point::from_xy(origin, y),
                    &glyphs,
                    font,
                    &text.text,
                    size,
                    false,
                );
            }
        }
    }

    fn set_fill(&mut self, color: Option<PdfColor>) {
        self.surface.set_fill(color.map(|color| Fill {
            paint: color.rgb().into(),
            ..Fill::default()
        }));
    }
}

fn glyph_clusters<'a>(
    run: &'a Run<'a, ()>,
) -> impl Iterator<Item = (Cluster<'a, ()>, Range<usize>)> + 'a {
    let mut clusters = run.visual_clusters().peekable();
    std::iter::from_fn(move || {
        let cluster = clusters.next()?;
        let mut range = cluster.text_range();
        // Parley puts continuations after the main glyph cluster in visual order.
        // Their logical byte ranges precede it in a right-to-left run.
        if cluster.is_ligature_start() {
            while let Some(component) = clusters.next_if(Cluster::is_ligature_continuation) {
                let component = component.text_range();
                range.start = range.start.min(component.start);
                range.end = range.end.max(component.end);
            }
        }
        Some((cluster, range))
    })
}

fn normalize_text(text: &str) -> String {
    text.replace("\r\n", "\n")
        .chars()
        .filter_map(|character| match character {
            '\r' | '\n' => Some('\n'),
            '\t' => Some(' '),
            character if character.is_control() => None,
            character => Some(character),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::{glyph_clusters, PdfDocument, PdfFont};

    #[test]
    fn rtl_paragraphs_and_truncated_labels_keep_their_column_width() {
        let mut document = PdfDocument::new(true).unwrap();
        document.add_page(320.0, 420.0, |page| {
            let heading = page.layout_text(
                "\u{2068}900Project\u{2069} | تقرير",
                200.0,
                PdfFont::Bold,
                13.0,
            );
            assert!(heading.layout.is_rtl());
            assert_eq!(heading.right_edge, Some(200.0));
            let wrapped = page.layout_wrapped_text(
                "تجربة طباعة النص المختلط ١٢٣ · 900Project · हिन्दी परीक्षण",
                100.0,
                PdfFont::Regular,
                12.0,
                1,
            );
            let last = wrapped.ellipsis.expect("long Arabic label must truncate");
            assert!(last.layout.is_rtl());
            assert_eq!(last.right_edge, Some(100.0));
            assert!(last.layout.width() <= 100.0);

            let label = page.layout_wrapped_text(
                "FX-00 progress review for the next field visit",
                94.0,
                PdfFont::Bold,
                10.0,
                1,
            );
            let last = label.ellipsis.unwrap();
            assert!(
                !last.layout.is_rtl(),
                "Latin task titles must end with the ellipsis"
            );
            assert!(last.text.starts_with("FX-00") && last.text.ends_with('…'));
            assert_eq!(last.right_edge, Some(94.0));
        });
    }

    #[test]
    fn shaped_arabic_and_devanagari_clusters_keep_their_source_text() {
        let mut document = PdfDocument::new(false).unwrap();
        for sample in ["خُطَّة الإطلاق", "हिन्दी परीक्षण — क्षितिज १२३", "1 घं॰ 2 मि॰"]
        {
            let shaped = document
                .text
                .shape(sample.into(), PdfFont::Regular, 12.0, None);
            let mut ranges = Vec::new();
            for run in shaped.layout.get(0).unwrap().runs() {
                for (cluster, range) in glyph_clusters(&run) {
                    assert!(cluster.glyphs().all(|glyph| glyph.id != 0));
                    ranges.push(range);
                }
            }
            ranges.sort_unstable_by_key(|range| range.start);
            let logical_text = ranges
                .into_iter()
                .map(|range| &sample[range])
                .collect::<String>();
            assert_eq!(logical_text, sample);
        }
    }
}
