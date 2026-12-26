use std::{collections::HashMap, fmt::Display, sync::OnceLock};

use chrono::{DateTime, NaiveDate};

#[derive(Clone, Copy, Default)]
pub(crate) enum ReportLocale {
    #[default]
    English,
    French,
    Spanish,
    Arabic,
    Swahili,
    Hindi,
}

impl ReportLocale {
    pub(crate) fn from_setting(value: Option<&str>) -> Self {
        let language = value
            .unwrap_or_default()
            .split(['-', '_'])
            .next()
            .unwrap_or_default();
        match language.to_ascii_lowercase().as_str() {
            "fr" => Self::French,
            "es" => Self::Spanish,
            "ar" => Self::Arabic,
            "sw" => Self::Swahili,
            "hi" => Self::Hindi,
            _ => Self::English,
        }
    }

    pub(crate) fn is_rtl(self) -> bool {
        matches!(self, Self::Arabic)
    }

    /// Keep a complete message together in the same order as the interface catalog.
    pub(crate) fn text(self, [en, fr, es, ar, sw, hi]: [&str; 6]) -> &str {
        match self {
            Self::English => en,
            Self::French => fr,
            Self::Spanish => es,
            Self::Arabic => ar,
            Self::Swahili => sw,
            Self::Hindi => hi,
        }
    }

    /// Expand only template tokens. A name such as "Phase {status}" is data,
    /// even if the template has another placeholder with the same spelling.
    pub(crate) fn phrase(self, messages: [&str; 6], fields: &[(&str, String)]) -> String {
        #[cfg(test)]
        for message in messages {
            let tokens = message
                .split('{')
                .skip(1)
                .map(|part| part.split_once('}').unwrap().0)
                .collect::<Vec<_>>();
            assert_eq!(tokens.len(), fields.len(), "{message}");
            for (name, _) in fields {
                assert!(tokens.contains(name), "missing {name} in {message}");
            }
        }

        let mut rest = self.text(messages);
        let mut result = String::with_capacity(rest.len());
        while let Some((before, after)) = rest.split_once('{') {
            let Some((key, tail)) = after.split_once('}') else {
                break;
            };
            let Some((_, value)) = fields.iter().find(|(name, _)| *name == key) else {
                break;
            };
            result.push_str(before);
            result.push_str(value);
            rest = tail;
        }
        result.push_str(rest);
        result
    }

    /// Isolate directional runs so adjacent timestamps, punctuation and
    /// translated words cannot reorder mixed-script names and codes.
    pub(crate) fn user(self, value: &str) -> String {
        if self.is_rtl() || value.chars().any(|c| matches!(c, '\u{0590}'..='\u{08ff}' | '\u{fb1d}'..='\u{fdff}' | '\u{fe70}'..='\u{feff}')) {
            format!("\u{2068}{value}\u{2069}")
        } else {
            value.into()
        }
    }

    pub(crate) fn project_status(self, code: &str) -> &str {
        match code {
            "active" => self.text(["Active", "Actif", "Activo", "نشط", "Inaendelea", "सक्रिय"]),
            "archived" => self.text([
                "Archived",
                "Archivé",
                "Archivado",
                "مؤرشف",
                "Imehifadhiwa kwenye kumbukumbu",
                "संग्रहीत",
            ]),
            "completed" => self.text([
                "Completed",
                "Terminé",
                "Completado",
                "مكتمل",
                "Imekamilika",
                "पूर्ण",
            ]),
            "on_hold" => self.text([
                "On hold",
                "En attente",
                "En pausa",
                "معلّق",
                "Imesitishwa",
                "स्थगित",
            ]),
            _ => code,
        }
    }

    pub(crate) fn task_status(self, code: &str) -> &str {
        match code {
            "backlog" => self.text([
                "Backlog",
                "En attente",
                "Pendiente",
                "قائمة الانتظار",
                "Foleni",
                "बैकलॉग",
            ]),
            "todo" => self.text([
                "To do",
                "À faire",
                "Por hacer",
                "للإنجاز",
                "Ya kufanya",
                "करना है",
            ]),
            "in_progress" => self.text([
                "In progress",
                "En cours",
                "En progreso",
                "قيد التنفيذ",
                "Inaendelea",
                "प्रगति में",
            ]),
            "review" => self.text(["Review", "Revue", "Revisión", "مراجعة", "Mapitio", "समीक्षा"]),
            "done" => self.text(["Done", "Terminé", "Hecho", "مكتمل", "Imekamilika", "पूर्ण"]),
            _ => code,
        }
    }

    // PDFs include the snapshot's full date window. Only the share
    // summary filters out dates before today.
    pub(crate) fn calendar_heading(self) -> &'static str {
        self.text([
            "Calendar events:",
            "Événements du calendrier :",
            "Eventos del calendario:",
            "أحداث التقويم:",
            "Matukio ya kalenda:",
            "कैलेंडर के इवेंट:",
        ])
    }

    pub(crate) fn event(self, source: &str) -> &'static str {
        match source {
            "task_start" => self.text([
                "Task start",
                "Début de la tâche",
                "Inicio de tarea",
                "بداية المهمة",
                "Mwanzo wa kazi",
                "कार्य आरंभ",
            ]),
            "task_due" => self.text([
                "Task due",
                "Échéance de la tâche",
                "Vencimiento de tarea",
                "استحقاق المهمة",
                "Tarehe ya mwisho ya kazi",
                "कार्य की नियत तिथि",
            ]),
            "milestone" => self.text([
                "Milestone",
                "Jalon",
                "Hito",
                "معلم",
                "Hatua muhimu",
                "मुख्य पड़ाव",
            ]),
            _ => self.text([
                "Calendar event",
                "Événement",
                "Evento",
                "حدث",
                "Tukio",
                "कार्यक्रम",
            ]),
        }
    }

    pub(crate) fn unassigned(self) -> &'static str {
        self.text([
            "Unassigned",
            "Sans responsable",
            "Sin asignar",
            "غير مسندة",
            "Haijakabidhiwa",
            "किसी को नहीं सौंपा गया",
        ])
    }

    pub(crate) fn weekdays(self, working: &[u8]) -> String {
        let days = match self {
            Self::English => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
            Self::French => ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
            Self::Spanish => ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"],
            Self::Arabic => [
                "الاثنين",
                "الثلاثاء",
                "الأربعاء",
                "الخميس",
                "الجمعة",
                "السبت",
                "الأحد",
            ],
            Self::Swahili => [
                "Jumatatu", "Jumanne", "Jumatano", "Alhamisi", "Ijumaa", "Jumamosi", "Jumapili",
            ],
            Self::Hindi => ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"],
        };
        working
            .iter()
            .filter_map(|&day| days.get(day as usize).copied())
            .collect::<Vec<_>>()
            .join(if self.is_rtl() { "، " } else { ", " })
    }

    pub(crate) fn money(self, amount: i64, currency: Option<&str>) -> String {
        let label = currency.map(str::trim).filter(|value| !value.is_empty());
        let currency = label.and_then(|label| {
            let code = label.to_ascii_uppercase();
            currency_precision(&code).map(|precision| (code, precision))
        });
        match (currency, label) {
            (Some((code, precision)), _) => {
                let scale = 10_u64.pow(precision);
                let magnitude = amount.unsigned_abs();
                let sign = if amount < 0 { "-" } else { "" };
                let whole = self.number(magnitude / scale);
                if precision == 0 {
                    format!("{sign}{whole} {code}")
                } else {
                    let decimal = match self {
                        Self::French | Self::Spanish => ',',
                        Self::Arabic => '\u{066b}',
                        _ => '.',
                    };
                    let fraction = magnitude % scale;
                    let fraction = self
                        .localize_digits(format!("{fraction:0width$}", width = precision as usize));
                    format!("{sign}{whole}{decimal}{fraction} {code}")
                }
            }
            (None, label) => {
                let units = self.text([
                    "minor units",
                    "unités mineures",
                    "unidades menores",
                    "وحدات نقدية صغرى",
                    "vitengo vidogo vya sarafu",
                    "मुद्रा की छोटी इकाइयाँ",
                ]);
                let amount = self.number(amount);
                match label {
                    Some(code) => format!("{amount} {units} ({code})"),
                    None => format!("{amount} {units}"),
                }
            }
        }
    }

    pub(crate) fn number(self, value: impl Display) -> String {
        let signed = value.to_string();
        let (sign, digits) = signed
            .strip_prefix('-')
            .map_or(("", signed.as_str()), |digits| ("-", digits));
        let separator = match self {
            Self::French => '\u{202F}',
            Self::Spanish => '.',
            Self::Arabic => '\u{066c}',
            _ => ',',
        };
        // Spanish groups numbers starting with five digits. Hindi groups by two
        // digits to the left of the three-digit units group.
        let minimum_digits = if matches!(self, Self::Spanish) { 5 } else { 4 };
        if digits.len() < minimum_digits || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
            return self.localize_digits(signed);
        }
        let secondary_group = if matches!(self, Self::Hindi) { 2 } else { 3 };
        let mut grouped = sign.to_string();
        for (index, digit) in digits.bytes().enumerate() {
            let remaining = digits.len() - index;
            if index != 0
                && (remaining == 3 || (remaining > 3 && (remaining - 3) % secondary_group == 0))
            {
                grouped.push(separator);
            }
            grouped.push(char::from(digit));
        }
        self.localize_digits(grouped)
    }

    fn localize_digits(self, text: String) -> String {
        if matches!(self, Self::Arabic) {
            const ARABIC_DIGITS: [char; 10] = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
            text.chars()
                .map(|character| {
                    character
                        .to_digit(10)
                        .map_or(character, |digit| ARABIC_DIGITS[digit as usize])
                })
                .collect()
        } else {
            text
        }
    }

    pub(crate) fn date(self, date: NaiveDate) -> String {
        let pattern = match self {
            Self::English => "%Y-%m-%d",
            Self::French | Self::Swahili => "%d/%m/%Y",
            Self::Spanish | Self::Arabic | Self::Hindi => "%-d/%-m/%Y",
        };
        self.localize_digits(date.format(pattern).to_string())
    }

    pub(crate) fn date_text(self, value: &str) -> String {
        NaiveDate::parse_from_str(value, "%Y-%m-%d")
            .map(|date| self.date(date))
            .unwrap_or_else(|_| value.into())
    }

    pub(crate) fn timestamp(self, timestamp: i64) -> String {
        DateTime::from_timestamp_millis(timestamp)
            .map(|value| {
                let time = self.localize_digits(value.format("%H:%M").to_string());
                format!(
                    "{} {}{time} UTC",
                    self.date(value.date_naive()),
                    self.numeric_boundary()
                )
            })
            .unwrap_or_else(|| timestamp.to_string())
    }

    pub(crate) fn numeric_boundary(self) -> &'static str {
        // Keep adjacent Arabic-digit fields in chronological order.
        if matches!(self, Self::Arabic) {
            "\u{200e}"
        } else {
            ""
        }
    }

    pub(crate) fn percent(self, ratio: f64) -> String {
        let suffix = match self {
            Self::French | Self::Spanish => "\u{00a0}%",
            Self::Arabic => "\u{066a}",
            _ => "%",
        };
        let number = self.number(rounded_percent(ratio));
        format!("{number}{suffix}")
    }

    pub(crate) fn compact_minutes(self, total_minutes: i64) -> String {
        let total_minutes = total_minutes.max(0);
        let hours = total_minutes / 60;
        let minutes = total_minutes % 60;
        let hours_label = self.number(hours);
        let minutes_label = self.number(minutes);
        let (hours_label, minutes_label, joiner) = match self {
            Self::English => (format!("{hours_label}h"), format!("{minutes_label}m"), " "),
            Self::French => (
                format!("{hours_label}\u{202f}h"),
                format!("{minutes_label}\u{00a0}min"),
                " ",
            ),
            Self::Spanish => (
                format!("{hours_label} h"),
                format!("{minutes_label} min"),
                " ",
            ),
            Self::Arabic => (
                format!("{hours_label} س"),
                format!("{minutes_label} د"),
                " و",
            ),
            Self::Swahili => (
                format!("saa {hours_label}"),
                format!("dakika {minutes_label}"),
                " na ",
            ),
            Self::Hindi => (
                format!("{hours_label} घं॰"),
                format!("{minutes_label} मि॰"),
                " ",
            ),
        };
        let duration = if hours == 0 {
            minutes_label
        } else if minutes == 0 && !matches!(self, Self::English) {
            hours_label
        } else {
            format!("{hours_label}{joiner}{minutes_label}")
        };
        if matches!(self, Self::Arabic) {
            format!("\u{2067}{duration}\u{2069}")
        } else {
            duration
        }
    }
}

fn rounded_percent(ratio: f64) -> String {
    let sign = if ratio.is_sign_negative() { "-" } else { "" };
    if ratio.is_nan() {
        return "NaN".into();
    }
    if ratio.is_infinite() {
        return format!("{sign}∞");
    }

    // Scale and round the shortest decimal representation as Intl does. Binary
    // multiplication can move a decimal tie such as 0.145 below the midpoint.
    let decimal = ratio.abs().to_string();
    let (whole, fraction) = decimal.split_once('.').unwrap_or((&decimal, ""));
    let digit = |index| fraction.as_bytes().get(index).copied().unwrap_or(b'0') - b'0';
    let hundredths = 10 * digit(0) + digit(1) + u8::from(digit(2) >= 5);
    if whole == "0" {
        format!("{sign}{hundredths}")
    } else if hundredths == 100 {
        // A nonzero fractional part fits only below the integral f64 range.
        let next_whole = ratio.abs().trunc() as u64 + 1;
        format!("{sign}{next_whole}00")
    } else {
        format!("{sign}{whole}{hundredths:02}")
    }
}

fn currency_precision(code: &str) -> Option<u32> {
    static PRECISION: OnceLock<HashMap<String, u32>> = OnceLock::new();
    PRECISION
        .get_or_init(|| {
            serde_json::from_str(include_str!("../../src/lib/currency-digits.json"))
                .expect("bundled currency precision must be valid JSON")
        })
        .get(code)
        .copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn report_tokens_preserve_names_and_allow_reordering() {
        let messages = [
            "{name} / {status}",
            "{status} : {name}",
            "{name} / {status}",
            "{name} / {status}",
            "{name} / {status}",
            "{name} / {status}",
        ];
        let fields = [
            ("name", "Plan {status} $&".into()),
            ("status", "Actif".into()),
        ];
        assert_eq!(
            ReportLocale::French.phrase(messages, &fields),
            "Actif : Plan {status} $&"
        );
        assert_eq!(ReportLocale::Hindi.task_status("custom"), "custom");
        assert_eq!(
            ReportLocale::Arabic.user("USD 10"),
            "\u{2068}USD 10\u{2069}"
        );
        assert_eq!(ReportLocale::English.user("خطة"), "\u{2068}خطة\u{2069}");
    }

    #[test]
    fn report_labels_cover_saved_language_and_unknown_currency_codes() {
        for (code, units, friday, active) in [
            ("en", "minor units", "Fri", "Active"),
            ("fr", "unités mineures", "ven.", "Actif"),
            ("es", "unidades menores", "vie", "Activo"),
            ("ar", "وحدات نقدية صغرى", "الجمعة", "نشط"),
            ("sw", "vitengo vidogo vya sarafu", "Ijumaa", "Inaendelea"),
            ("hi", "मुद्रा की छोटी इकाइयाँ", "शुक्र", "सक्रिय"),
        ] {
            let language = ReportLocale::from_setting(Some(code));
            assert_eq!(language.weekdays(&[4]), friday);
            assert_eq!(language.project_status("active"), active);
            assert_eq!(
                language.money(123, None),
                format!("{} {units}", language.number(123))
            );
            assert_eq!(
                language.money(-123, Some("ZZZ")),
                format!("{} {units} (ZZZ)", language.number(-123))
            );
        }
    }

    #[test]
    fn displays_signed_minor_units_with_iso_currency_precision() {
        let locale = ReportLocale::English;
        for (minor, currency, expected) in [
            (12_345, Some(" usd "), "123.45 USD"),
            (-1, Some("USD"), "-0.01 USD"),
            (0, Some("USD"), "0.00 USD"),
            (12_345, Some("JPY"), "12,345 JPY"),
            (-12_345, Some("KWD"), "-12.345 KWD"),
            (12_345, Some("IQD"), "12.345 IQD"),
            (12_345, Some("CLF"), "1.2345 CLF"),
            (i64::MIN, Some("USD"), "-92,233,720,368,547,758.08 USD"),
            (i64::MAX, Some("CLF"), "922,337,203,685,477.5807 CLF"),
            (12_345, Some("ZZz"), "12,345 minor units (ZZz)"),
            (12_345, Some("XAU"), "12,345 minor units (XAU)"),
            (-12_345, Some(" "), "-12,345 minor units"),
            (12_345, None, "12,345 minor units"),
        ] {
            assert_eq!(locale.money(minor, currency), expected);
        }
    }

    #[test]
    fn formats_saved_workspace_locale() {
        for (setting, money, date) in [
            ("en", "1,234,567.89 USD", "2026-07-01"),
            ("FR-fr", "1\u{202f}234\u{202f}567,89 USD", "01/07/2026"),
            ("es_MX", "1.234.567,89 USD", "1/7/2026"),
            ("ar", "١٬٢٣٤٬٥٦٧٫٨٩ USD", "١/٧/٢٠٢٦"),
            ("sw", "1,234,567.89 USD", "01/07/2026"),
            ("hi", "12,34,567.89 USD", "1/7/2026"),
            ("unsupported", "1,234,567.89 USD", "2026-07-01"),
        ] {
            let locale = ReportLocale::from_setting(Some(setting));
            assert_eq!(locale.money(123_456_789, Some("USD")), money);
            assert_eq!(locale.date_text("2026-07-01"), date);
        }
        assert_eq!(ReportLocale::Spanish.number(1234), "1234");
        assert_eq!(ReportLocale::French.percent(0.75), "75\u{00a0}%");
        assert_eq!(
            ReportLocale::English.date_text("existing value"),
            "existing value"
        );
    }

    #[test]
    fn rounds_percentages_away_from_zero_at_decimal_ties() {
        for (ratio, expected) in [
            (0., "0%"),
            (-0., "-0%"),
            (-0.001, "-0%"),
            (0.004999999999999999, "0%"),
            (0.005, "1%"),
            (-0.005, "-1%"),
            (0.145, "15%"),
            (-0.145, "-15%"),
            (0.995, "100%"),
            (1.005, "101%"),
            (1.995, "200%"),
            (12.345, "1,235%"),
            (f64::INFINITY, "∞%"),
            (f64::NEG_INFINITY, "-∞%"),
            (f64::NAN, "NaN%"),
        ] {
            assert_eq!(ReportLocale::English.percent(ratio), expected);
        }
        assert_eq!(ReportLocale::Arabic.percent(0.145), "١٥٪");
        assert_eq!(ReportLocale::French.percent(-0.005), "-1\u{00a0}%");
    }

    #[test]
    fn localizes_duration_units_and_keeps_english_labels() {
        for (locale, zero, hour, mixed) in [
            (ReportLocale::English, "0m", "1h 0m", "1h 2m"),
            (
                ReportLocale::French,
                "0\u{00a0}min",
                "1\u{202f}h",
                "1\u{202f}h 2\u{00a0}min",
            ),
            (ReportLocale::Spanish, "0 min", "1 h", "1 h 2 min"),
            (
                ReportLocale::Arabic,
                "\u{2067}٠ د\u{2069}",
                "\u{2067}١ س\u{2069}",
                "\u{2067}١ س و٢ د\u{2069}",
            ),
            (
                ReportLocale::Swahili,
                "dakika 0",
                "saa 1",
                "saa 1 na dakika 2",
            ),
            (ReportLocale::Hindi, "0 मि॰", "1 घं॰", "1 घं॰ 2 मि॰"),
        ] {
            assert_eq!(locale.compact_minutes(i64::MIN), zero);
            assert_eq!(locale.compact_minutes(0), zero);
            assert_eq!(locale.compact_minutes(60), hour);
            assert_eq!(locale.compact_minutes(62), mixed);
        }
    }
}
