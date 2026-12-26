import type { SupportedLocale } from "./types";
import type { REMINDER_OPTIONS } from "../backup-reminders";

type ReminderCopy = {
  title: string;
  due: string;
  last: string;
  missing: string;
  choose: string;
  verify: string;
  unrecorded: string;
  options: Record<(typeof REMINDER_OPTIONS)[number], string>;
};

export const BACKUP_REMINDERS: Record<SupportedLocale, ReminderCopy> = {
  en: {
    title: "Backup reminders",
    due: "Time to back up this workspace",
    last: "Last recorded backup",
    missing: "No backup recorded for this workspace yet.",
    choose: "Review backup settings",
    verify: "Check this backup",
    unrecorded: "The backup was saved, but its date could not be recorded.",
    options: { 1: "Daily", 7: "Weekly", 30: "Every 30 days", 0: "Off" },
  },
  fr: {
    title: "Rappels de sauvegarde",
    due: "Pensez à sauvegarder cet espace de travail",
    last: "Dernière sauvegarde enregistrée",
    missing: "Aucune sauvegarde enregistrée pour cet espace de travail.",
    choose: "Voir les options de sauvegarde",
    verify: "Vérifier cette sauvegarde",
    unrecorded: "La sauvegarde a réussi, mais sa date n’a pas pu être enregistrée.",
    options: { 1: "Chaque jour", 7: "Chaque semaine", 30: "Tous les 30 jours", 0: "Désactivés" },
  },
  es: {
    title: "Recordatorios de copia de seguridad",
    due: "Es hora de hacer una copia de seguridad",
    last: "Última copia registrada",
    missing: "Aún no se ha registrado ninguna copia de este espacio de trabajo.",
    choose: "Ver opciones de copia de seguridad",
    verify: "Verificar esta copia",
    unrecorded: "Se guardó la copia, pero no se pudo registrar la fecha.",
    options: { 1: "Cada día", 7: "Cada semana", 30: "Cada 30 días", 0: "Desactivados" },
  },
  ar: {
    title: "تذكيرات النسخ الاحتياطي",
    due: "حان وقت نسخ مساحة العمل احتياطيًا",
    last: "آخر نسخة احتياطية مسجّلة",
    missing: "لم تُسجّل أي نسخة احتياطية لمساحة العمل هذه بعد.",
    choose: "مراجعة إعدادات النسخ الاحتياطي",
    verify: "التحقق من هذه النسخة",
    unrecorded: "حُفظت النسخة الاحتياطية ولكن تعذّر تسجيل تاريخها.",
    options: { 1: "يوميًا", 7: "أسبوعيًا", 30: "كل 30 يومًا", 0: "إيقاف" },
  },
  sw: {
    title: "Vikumbusho vya nakala rudufu",
    due: "Ni wakati wa kuhifadhi nakala rudufu ya eneo hili la kazi",
    last: "Nakala rudufu ya mwisho iliyorekodiwa",
    missing: "Bado hakuna nakala rudufu iliyorekodiwa ya eneo hili la kazi.",
    choose: "Angalia mipangilio ya nakala rudufu",
    verify: "Hakiki nakala hii rudufu",
    unrecorded: "Nakala rudufu ilihifadhiwa lakini tarehe yake haikuweza kurekodiwa.",
    options: { 1: "Kila siku", 7: "Kila wiki", 30: "Kila siku 30", 0: "Zima" },
  },
  hi: {
    title: "बैकअप के रिमाइंडर",
    due: "इस कार्यक्षेत्र का बैकअप लेने का समय है",
    last: "पिछला दर्ज बैकअप",
    missing: "इस कार्यक्षेत्र के लिए अभी तक कोई बैकअप दर्ज नहीं है।",
    choose: "बैकअप सेटिंग देखें",
    verify: "यह बैकअप जाँचें",
    unrecorded: "बैकअप सहेजा गया लेकिन उसकी तारीख दर्ज नहीं हो सकी।",
    options: { 1: "हर दिन", 7: "हर सप्ताह", 30: "हर 30 दिन", 0: "बंद" },
  },
};
