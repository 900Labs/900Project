import type { SupportedLocale } from "./types";

const en = {
  title: "Restore a backup",
  close: "Close recovery",
  reset: "Start over",
  checkHeading: "Check the backup first",
  sourceHint:
    "Keep the backup database and its matching .attachments folder together on a local drive. Older backups may need attachments copied separately.",
  sourcePath: "Backup database",
  browseSource: "Browse for backup",
  encrypted: "Encrypted backup",
  unencrypted: "Unencrypted backup",
  passphrase: "Backup passphrase",
  pin: "Workspace PIN",
  pinHint:
    "If the workspace lock was enabled when the backup was made, enter the PIN that was in use at that time.",
  verify: "Verify backup",
  verifying: "Checking the database and attachments…",
  verified: "Backup verified",
  projects: "Projects",
  tasks: "Tasks",
  attachments: "Attachments",
  attachmentSize: "Attachment size",
  destinationHeading: "Restore a copy",
  destinationHint:
    "Choose a new file on a local drive. Recovery never overwrites an existing workspace. Any required conversion of older data happens on the copy.",
  destinationPath: "New workspace path",
  browseDestination: "Browse for restore location",
  restore: "Restore to new location",
  restoring: "Restoring the database and attachments…",
  restored: "Backup restored",
  restoredPath: "Restored workspace",
  opening: "Opening the restored workspace…",
  open: "Open restored workspace",
  openPassphrase: "Restored workspace passphrase",
  openPassphraseHint:
    "Re-enter the backup passphrase to open the restored copy.",
  openPinHint:
    "If the workspace uses a PIN, enter it on the unlock screen after opening.",
  errorOpen:
    "The copy was restored. It could not be opened. If it is encrypted, check the passphrase and try again. You can also select the restored file in the form for opening a workspace.",
  recovery_source:
    "The backup database could not be read. Choose the backup file again and check that its local drive is connected and readable.",
  recovery_credentials:
    "The backup could not be unlocked. Check whether it is encrypted and enter the original backup passphrase if required.",
  recovery_pin:
    "Enter the workspace PIN that was in use when this backup was made, then try again.",
  recovery_attachments:
    "Some attachments are missing or could not be verified. Find the matching .attachments folder and place it next to the backup database, or choose another complete backup.",
  recovery_database:
    "The backup database failed its checks. Try another backup with its matching .attachments folder.",
  recovery_in_use:
    "The backup or destination is in use. Close the workspace in every running copy of 900Project, then try again.",
  recovery_destination:
    "This restore location is unavailable. Choose a new filename in a writable local folder with room for the database and attachments.",
  recovery_changed:
    "The backup changed since verification. Keep the database and its matching .attachments folder together, then verify the backup again.",
  recovery_sync:
    "The copy was created, but the drive could not confirm the save. Keep your backup and check the new copy. Choose another filename if you retry.",
  recovery_io:
    "The operation could not be completed. Check that the local drive is connected, readable and has free space, then try again.",
};

export const RECOVERY_COPY: Record<SupportedLocale, typeof en> = {
  en,
  fr: {
    title: "Restaurer une sauvegarde",
    close: "Fermer la restauration",
    reset: "Recommencer",
    checkHeading: "Vérifier la sauvegarde",
    sourceHint:
      "Conservez la base de données de sauvegarde et son dossier .attachments ensemble sur un disque local. Pour les anciennes sauvegardes, il peut être nécessaire de copier les pièces jointes séparément.",
    sourcePath: "Base de données de sauvegarde",
    browseSource: "Parcourir les sauvegardes",
    encrypted: "Sauvegarde chiffrée",
    unencrypted: "Sauvegarde non chiffrée",
    passphrase: "Phrase secrète de la sauvegarde",
    pin: "Code PIN de l’espace de travail",
    pinHint:
      "Si le verrouillage par code PIN était activé lors de la sauvegarde, saisissez le code utilisé à ce moment-là.",
    verify: "Vérifier la sauvegarde",
    verifying: "Vérification de la base de données et des pièces jointes…",
    verified: "Sauvegarde vérifiée",
    projects: "Projets",
    tasks: "Tâches",
    attachments: "Pièces jointes",
    attachmentSize: "Taille des pièces jointes",
    destinationHeading: "Restaurer une copie",
    destinationHint:
      "Choisissez un nouveau fichier sur un disque local. La restauration n’écrase jamais un espace de travail existant. Toute conversion nécessaire des données anciennes s’effectue sur la copie.",
    destinationPath: "Chemin du nouvel espace de travail",
    browseDestination: "Choisir l’emplacement de restauration",
    restore: "Restaurer dans un nouvel emplacement",
    restoring: "Restauration de la base de données et des pièces jointes…",
    restored: "Sauvegarde restaurée",
    restoredPath: "Espace de travail restauré",
    opening: "Ouverture de l’espace de travail restauré…",
    open: "Ouvrir l’espace de travail restauré",
    openPassphrase: "Phrase secrète de l’espace restauré",
    openPassphraseHint:
      "Saisissez à nouveau la phrase secrète de la sauvegarde pour ouvrir la copie restaurée.",
    openPinHint:
      "Si l’espace de travail utilise un code PIN, saisissez-le sur l’écran de déverrouillage après l’ouverture.",
    errorOpen:
      "La copie a été restaurée. L’ouverture a échoué. Si la copie est chiffrée, vérifiez la phrase secrète et réessayez. Vous pouvez aussi sélectionner le fichier restauré dans le formulaire d’ouverture d’un espace de travail.",
    recovery_source:
      "Impossible de lire la base de données de sauvegarde. Sélectionnez de nouveau le fichier de sauvegarde et vérifiez que son disque local est connecté et lisible.",
    recovery_credentials:
      "Impossible de déverrouiller la sauvegarde. Vérifiez si elle est chiffrée et saisissez sa phrase secrète d’origine si nécessaire.",
    recovery_pin:
      "Saisissez le code PIN utilisé par l’espace de travail au moment de la sauvegarde, puis réessayez.",
    recovery_attachments:
      "Certaines pièces jointes manquent ou n’ont pas pu être vérifiées. Placez le dossier .attachments correspondant à côté de la base de données de sauvegarde ou choisissez une autre sauvegarde complète.",
    recovery_database:
      "La base de données de sauvegarde n’a pas passé les vérifications. Essayez une autre sauvegarde avec son dossier .attachments.",
    recovery_in_use:
      "La sauvegarde ou la destination est en cours d’utilisation. Fermez l’espace de travail dans toutes les instances de 900Project, puis réessayez.",
    recovery_destination:
      "Cet emplacement de restauration est indisponible. Choisissez un nouveau nom de fichier dans un dossier local accessible en écriture et disposant d’assez d’espace pour la base de données et les pièces jointes.",
    recovery_changed:
      "La sauvegarde a changé depuis sa vérification. Conservez la base de données et le dossier .attachments correspondant ensemble, puis vérifiez de nouveau la sauvegarde.",
    recovery_sync:
      "La copie a été créée, mais le disque n’a pas pu confirmer l’enregistrement. Conservez la sauvegarde et vérifiez la copie. Si vous réessayez, choisissez un autre nom.",
    recovery_io:
      "L’opération a échoué. Vérifiez que le disque local est connecté, que vous pouvez accéder à ses fichiers et qu’il reste assez d’espace libre. Réessayez ensuite.",
  },
  es: {
    title: "Restaurar una copia de seguridad",
    close: "Cerrar la restauración",
    reset: "Volver a empezar",
    checkHeading: "Verificar primero la copia de seguridad",
    sourceHint:
      "Guarda la base de datos de la copia de seguridad y su carpeta .attachments juntas en una unidad local. Es posible que debas copiar por separado los archivos adjuntos de las copias antiguas.",
    sourcePath: "Base de datos de la copia de seguridad",
    browseSource: "Buscar una copia de seguridad",
    encrypted: "Copia de seguridad cifrada",
    unencrypted: "Copia de seguridad sin cifrar",
    passphrase: "Contraseña de la copia de seguridad",
    pin: "PIN del espacio de trabajo",
    pinHint:
      "Si el bloqueo del espacio de trabajo estaba activado cuando se creó la copia de seguridad, introduce el PIN que se usaba en ese momento.",
    verify: "Verificar la copia de seguridad",
    verifying: "Verificando la base de datos y los archivos adjuntos…",
    verified: "Copia de seguridad verificada",
    projects: "Proyectos",
    tasks: "Tareas",
    attachments: "Archivos adjuntos",
    attachmentSize: "Tamaño de los archivos adjuntos",
    destinationHeading: "Restaurar una copia",
    destinationHint:
      "Elige un archivo nuevo en una unidad local. La restauración nunca sobrescribe un espacio de trabajo existente. Si es necesario convertir datos antiguos, la conversión se realiza en la copia.",
    destinationPath: "Ruta del nuevo espacio de trabajo",
    browseDestination: "Elegir la ubicación de restauración",
    restore: "Restaurar en una nueva ubicación",
    restoring: "Restaurando la base de datos y los archivos adjuntos…",
    restored: "Copia de seguridad restaurada",
    restoredPath: "Espacio de trabajo restaurado",
    opening: "Abriendo el espacio de trabajo restaurado…",
    open: "Abrir el espacio de trabajo restaurado",
    openPassphrase: "Contraseña del espacio de trabajo restaurado",
    openPassphraseHint:
      "Vuelve a introducir la contraseña de la copia de seguridad para abrir la copia restaurada.",
    openPinHint:
      "Si el espacio de trabajo usa un PIN, introdúcelo en la pantalla de desbloqueo después de abrirlo.",
    errorOpen:
      "La copia se restauró. No se pudo abrir. Si está cifrada, comprueba la contraseña y vuelve a intentarlo. También puedes seleccionar el archivo restaurado en el formulario para abrir un espacio de trabajo.",
    recovery_source:
      "No se pudo leer la base de datos de la copia de seguridad. Vuelve a seleccionar el archivo y comprueba que la unidad local esté conectada y se pueda leer.",
    recovery_credentials:
      "No se pudo desbloquear la copia de seguridad. Comprueba si está cifrada e introduce su contraseña original si es necesario.",
    recovery_pin:
      "Introduce el PIN del espacio de trabajo que se usaba cuando se creó esta copia de seguridad y vuelve a intentarlo.",
    recovery_attachments:
      "Faltan archivos adjuntos o no se pudieron verificar. Coloca la carpeta .attachments correspondiente junto a la base de datos de la copia de seguridad o elige otra copia completa.",
    recovery_database:
      "La base de datos de la copia de seguridad no superó la verificación. Prueba con otra copia y su carpeta .attachments correspondiente.",
    recovery_in_use:
      "La copia de seguridad o el destino está en uso. Cierra el espacio de trabajo en todas las instancias de 900Project y vuelve a intentarlo.",
    recovery_destination:
      "Esta ubicación de restauración no está disponible. Elige un nombre de archivo nuevo en una carpeta local donde puedas escribir y haya espacio para la base de datos y los archivos adjuntos.",
    recovery_changed:
      "La copia de seguridad cambió desde que se verificó. Mantén juntos la base de datos y su carpeta .attachments, y vuelve a verificar la copia.",
    recovery_sync:
      "Se creó la copia, pero la unidad no pudo confirmar que se guardó. Conserva la copia de seguridad y revisa la nueva copia. Si lo intentas de nuevo, elige otro nombre.",
    recovery_io:
      "No se pudo completar la operación. Comprueba que la unidad local esté conectada, se pueda leer y tenga espacio libre. Después vuelve a intentarlo.",
  },
  ar: {
    title: "استعادة نسخة احتياطية",
    close: "إغلاق لوحة الاستعادة",
    reset: "البدء من جديد",
    checkHeading: "تحقّق من النسخة الاحتياطية أولًا",
    sourceHint:
      "احتفظ بقاعدة بيانات النسخة الاحتياطية ومجلد المرفقات المطابق ‎.attachments‎ معًا على قرص محلي. قد يلزم نسخ مرفقات النسخ الاحتياطية القديمة بشكل منفصل.",
    sourcePath: "قاعدة بيانات النسخة الاحتياطية",
    browseSource: "استعراض النسخ الاحتياطية",
    encrypted: "نسخة احتياطية مشفّرة",
    unencrypted: "نسخة احتياطية غير مشفّرة",
    passphrase: "عبارة مرور النسخة الاحتياطية",
    pin: "رمز PIN لمساحة العمل",
    pinHint:
      "إذا كان قفل مساحة العمل مفعّلًا عند إنشاء النسخة الاحتياطية، فأدخل رمز PIN الذي كان مستخدمًا حينها.",
    verify: "التحقّق من النسخة الاحتياطية",
    verifying: "جارٍ التحقّق من قاعدة البيانات والمرفقات…",
    verified: "تم التحقّق من النسخة الاحتياطية",
    projects: "المشاريع",
    tasks: "المهام",
    attachments: "المرفقات",
    attachmentSize: "حجم المرفقات",
    destinationHeading: "استعادة نسخة",
    destinationHint:
      "اختر ملفًا جديدًا على قرص محلي. لا تستبدل الاستعادة أي مساحة عمل موجودة. يُجرى أي تحويل مطلوب للبيانات القديمة على النسخة المستعادة.",
    destinationPath: "مسار مساحة العمل الجديدة",
    browseDestination: "اختيار موقع الاستعادة",
    restore: "الاستعادة إلى موقع جديد",
    restoring: "جارٍ استعادة قاعدة البيانات والمرفقات…",
    restored: "تمت استعادة النسخة الاحتياطية",
    restoredPath: "مساحة العمل المستعادة",
    opening: "جارٍ فتح مساحة العمل المستعادة…",
    open: "فتح مساحة العمل المستعادة",
    openPassphrase: "عبارة مرور مساحة العمل المستعادة",
    openPassphraseHint:
      "أعد إدخال عبارة مرور النسخة الاحتياطية لفتح النسخة المستعادة.",
    openPinHint:
      "إذا كانت مساحة العمل تستخدم رمز PIN، فأدخله في شاشة إلغاء القفل بعد الفتح.",
    errorOpen:
      "تمت استعادة النسخة. تعذّر فتحها. إذا كانت مشفّرة، فتحقّق من عبارة المرور وأعد المحاولة. يمكنك أيضًا اختيار الملف المستعاد في نموذج فتح مساحة العمل.",
    recovery_source:
      "تعذّرت قراءة قاعدة بيانات النسخة الاحتياطية. اختر ملف النسخة مرة أخرى وتحقّق من اتصال القرص المحلي وإمكانية القراءة منه.",
    recovery_credentials:
      "تعذّر إلغاء قفل النسخة الاحتياطية. تحقّق مما إذا كانت مشفّرة وأدخل عبارة مرورها الأصلية عند الحاجة.",
    recovery_pin:
      "أدخل رمز PIN الذي كانت مساحة العمل تستخدمه عند إنشاء هذه النسخة الاحتياطية، ثم أعد المحاولة.",
    recovery_attachments:
      "بعض المرفقات مفقودة أو تعذّر التحقّق منها. ضع مجلد المرفقات المطابق ‎.attachments‎ بجوار قاعدة بيانات النسخة الاحتياطية أو اختر نسخة كاملة أخرى.",
    recovery_database:
      "لم تجتز قاعدة بيانات النسخة الاحتياطية الفحوص. جرّب نسخة احتياطية أخرى مع مجلد المرفقات المطابق ‎.attachments‎.",
    recovery_in_use:
      "النسخة الاحتياطية أو موقع الاستعادة قيد الاستخدام. أغلق مساحة العمل في كل نسخ 900Project المفتوحة، ثم أعد المحاولة.",
    recovery_destination:
      "موقع الاستعادة غير متاح. اختر اسم ملف جديدًا في مجلد محلي قابل للكتابة وبه مساحة كافية لقاعدة البيانات والمرفقات.",
    recovery_changed:
      "تغيّرت النسخة الاحتياطية منذ التحقّق منها. احتفظ بقاعدة البيانات ومجلد المرفقات المطابق ‎.attachments‎ معًا، ثم أعد التحقّق من النسخة.",
    recovery_sync:
      "أُنشئت النسخة لكن تعذر على القرص تأكيد حفظها. احتفظ بالنسخة الاحتياطية وافحص النسخة الجديدة. اختر اسمًا آخر إذا أعدت المحاولة.",
    recovery_io:
      "تعذّر إكمال العملية. تحقّق من اتصال القرص المحلي وإمكانية القراءة منه وتوفّر مساحة خالية، ثم أعد المحاولة.",
  },
  sw: {
    title: "Rejesha nakala rudufu",
    close: "Funga paneli ya urejeshaji",
    reset: "Anza upya",
    checkHeading: "Hakiki nakala rudufu kwanza",
    sourceHint:
      "Weka hifadhidata ya nakala rudufu na folda yake ya .attachments pamoja kwenye diski ya ndani. Huenda ukahitaji kunakili viambatisho vya nakala za zamani kando.",
    sourcePath: "Hifadhidata ya nakala rudufu",
    browseSource: "Tafuta nakala rudufu",
    encrypted: "Nakala rudufu iliyosimbwa kwa njia fiche",
    unencrypted: "Nakala rudufu isiyosimbwa kwa njia fiche",
    passphrase: "Kaulisiri ya nakala rudufu",
    pin: "PIN ya eneo la kazi",
    pinHint:
      "Ikiwa kufuli la eneo la kazi lilikuwa limewashwa wakati nakala rudufu ilipoundwa, weka PIN iliyotumika wakati huo.",
    verify: "Hakiki nakala rudufu",
    verifying: "Inahakiki hifadhidata na viambatisho…",
    verified: "Nakala rudufu imehakikiwa",
    projects: "Miradi",
    tasks: "Kazi",
    attachments: "Viambatisho",
    attachmentSize: "Ukubwa wa viambatisho",
    destinationHeading: "Rejesha nakala",
    destinationHint:
      "Chagua faili mpya kwenye diski ya ndani. Urejeshaji hautafuta wala kubadilisha eneo la kazi lililopo. Data ya zamani ikihitaji kubadilishwa, mabadiliko yatafanywa kwenye nakala.",
    destinationPath: "Njia ya eneo jipya la kazi",
    browseDestination: "Chagua mahali pa kurejesha nakala",
    restore: "Rejesha kwenye eneo jipya",
    restoring: "Inarejesha hifadhidata na viambatisho…",
    restored: "Nakala rudufu imerejeshwa",
    restoredPath: "Eneo la kazi lililorejeshwa",
    opening: "Inafungua eneo la kazi lililorejeshwa…",
    open: "Fungua eneo la kazi lililorejeshwa",
    openPassphrase: "Kaulisiri ya eneo la kazi lililorejeshwa",
    openPassphraseHint:
      "Weka kaulisiri ya nakala rudufu tena ili kufungua nakala iliyorejeshwa.",
    openPinHint:
      "Ikiwa eneo la kazi linatumia PIN, iweke kwenye skrini ya kufungua kufuli baada ya kulifungua.",
    errorOpen:
      "Nakala imerejeshwa. Haikuweza kufunguliwa. Ikiwa imesimbwa kwa njia fiche, hakiki kaulisiri na ujaribu tena. Unaweza pia kuchagua faili iliyorejeshwa kwenye fomu ya kufungua eneo la kazi.",
    recovery_source:
      "Hifadhidata ya nakala rudufu haikuweza kusomwa. Chagua faili ya nakala tena na uhakikishe diski yake ya ndani imeunganishwa na inaweza kusomwa.",
    recovery_credentials:
      "Nakala rudufu haikuweza kufunguliwa. Angalia ikiwa imesimbwa kwa njia fiche na uweke kaulisiri yake ya awali ikihitajika.",
    recovery_pin:
      "Weka PIN ya eneo la kazi iliyotumika wakati nakala hii rudufu ilipoundwa, kisha ujaribu tena.",
    recovery_attachments:
      "Baadhi ya viambatisho havipo au havikuweza kuhakikiwa. Weka folda ya .attachments inayolingana kando ya hifadhidata ya nakala rudufu, au chagua nakala nyingine kamili.",
    recovery_database:
      "Hifadhidata ya nakala rudufu haikufaulu uhakiki. Jaribu nakala nyingine pamoja na folda yake ya .attachments.",
    recovery_in_use:
      "Nakala rudufu au eneo la kurejesha linatumika. Funga eneo la kazi katika kila 900Project iliyo wazi, kisha ujaribu tena.",
    recovery_destination:
      "Eneo hili la kurejesha halipatikani. Chagua jina jipya la faili kwenye folda ya ndani unayoweza kuandikia na yenye nafasi ya hifadhidata na viambatisho.",
    recovery_changed:
      "Nakala rudufu imebadilika tangu ilipohakikiwa. Weka hifadhidata na folda yake ya .attachments pamoja, kisha uhakiki nakala tena.",
    recovery_sync:
      "Nakala imeundwa, lakini diski haikuweza kuthibitisha kuwa imehifadhiwa. Weka nakala yako rudufu na ukague nakala mpya. Ukijaribu tena, chagua jina lingine.",
    recovery_io:
      "Hatua hii haikuweza kukamilika. Hakikisha diski ya ndani imeunganishwa, inaweza kusomwa na ina nafasi ya kutosha, kisha ujaribu tena.",
  },
  hi: {
    title: "बैकअप बहाल करें",
    close: "बहाली पैनल बंद करें",
    reset: "फिर से शुरू करें",
    checkHeading: "पहले बैकअप की जाँच करें",
    sourceHint:
      "बैकअप डेटाबेस और उसके .attachments फ़ोल्डर को स्थानीय ड्राइव पर साथ रखें। पुराने बैकअप के अटैचमेंट अलग से कॉपी करने पड़ सकते हैं।",
    sourcePath: "बैकअप डेटाबेस",
    browseSource: "बैकअप खोजें",
    encrypted: "एन्क्रिप्ट किया हुआ बैकअप",
    unencrypted: "बिना एन्क्रिप्शन वाला बैकअप",
    passphrase: "बैकअप का पासफ़्रेज़",
    pin: "कार्यक्षेत्र का पिन",
    pinHint:
      "अगर बैकअप बनाते समय कार्यक्षेत्र लॉक चालू था, तो उस समय इस्तेमाल होने वाला पिन डालें।",
    verify: "बैकअप की जाँच करें",
    verifying: "डेटाबेस और अटैचमेंट की जाँच हो रही है…",
    verified: "बैकअप की जाँच सफल रही",
    projects: "प्रोजेक्ट",
    tasks: "कार्य",
    attachments: "अटैचमेंट",
    attachmentSize: "अटैचमेंट का आकार",
    destinationHeading: "एक कॉपी बहाल करें",
    destinationHint:
      "स्थानीय ड्राइव पर नई फ़ाइल चुनें। बहाली से कोई मौजूदा कार्यक्षेत्र नहीं बदलेगा। पुराने डेटा का प्रारूप बदलना ज़रूरी हुआ, तो बदलाव कॉपी पर होगा।",
    destinationPath: "नए कार्यक्षेत्र का पथ",
    browseDestination: "बहाली की जगह चुनें",
    restore: "नई जगह पर बहाल करें",
    restoring: "डेटाबेस और अटैचमेंट बहाल हो रहे हैं…",
    restored: "बैकअप बहाल हो गया",
    restoredPath: "बहाल किया गया कार्यक्षेत्र",
    opening: "बहाल किया गया कार्यक्षेत्र खुल रहा है…",
    open: "बहाल किया गया कार्यक्षेत्र खोलें",
    openPassphrase: "बहाल किए गए कार्यक्षेत्र का पासफ़्रेज़",
    openPassphraseHint:
      "बहाल की गई कॉपी खोलने के लिए बैकअप का पासफ़्रेज़ फिर से डालें।",
    openPinHint:
      "अगर कार्यक्षेत्र के लिए पिन ज़रूरी है, तो खोलने के बाद अनलॉक स्क्रीन पर डालें।",
    errorOpen:
      "कॉपी बहाल हो गई। उसे खोला नहीं जा सका। अगर कॉपी एन्क्रिप्ट की गई है, तो पासफ़्रेज़ की जाँच करके फिर कोशिश करें। आप कार्यक्षेत्र खोलने वाले फ़ॉर्म में बहाल की गई फ़ाइल भी चुन सकते हैं।",
    recovery_source:
      "बैकअप डेटाबेस पढ़ा नहीं जा सका। बैकअप फ़ाइल फिर से चुनें और जाँचें कि स्थानीय ड्राइव जुड़ी हुई है और उसे पढ़ा जा सकता है।",
    recovery_credentials:
      "बैकअप अनलॉक नहीं हो सका। जाँचें कि वह एन्क्रिप्ट किया हुआ है या नहीं और ज़रूरत होने पर उसका मूल पासफ़्रेज़ डालें।",
    recovery_pin:
      "इस बैकअप को बनाते समय कार्यक्षेत्र का जो पिन इस्तेमाल होता था, वह डालकर फिर से कोशिश करें।",
    recovery_attachments:
      "कुछ अटैचमेंट गायब हैं या उनकी जाँच नहीं हो सकी। सही .attachments फ़ोल्डर बैकअप डेटाबेस के साथ रखें या कोई दूसरा पूरा बैकअप चुनें।",
    recovery_database:
      "बैकअप डेटाबेस जाँच में सफल नहीं हुआ। किसी दूसरे बैकअप और उसके .attachments फ़ोल्डर के साथ कोशिश करें।",
    recovery_in_use:
      "बैकअप या बहाली की जगह पहले से इस्तेमाल हो रही है। 900Project की सभी खुली विंडो में कार्यक्षेत्र बंद करके फिर कोशिश करें।",
    recovery_destination:
      "इस जगह पर बैकअप बहाल नहीं किया जा सकता। किसी ऐसे स्थानीय फ़ोल्डर में फ़ाइल का नया नाम चुनें जिसमें लिखने की अनुमति और डेटाबेस व अटैचमेंट के लिए पर्याप्त जगह हो।",
    recovery_changed:
      "जाँच के बाद बैकअप बदल गया है। डेटाबेस और उसके .attachments फ़ोल्डर को साथ रखें और बैकअप की फिर से जाँच करें।",
    recovery_sync:
      "कॉपी बन गई है, लेकिन ड्राइव ने सहेजे जाने की पुष्टि नहीं की। बैकअप सुरक्षित रखें और नई कॉपी जाँचें। दोबारा प्रयास करने पर दूसरा फ़ाइल नाम चुनें।",
    recovery_io:
      "कार्रवाई पूरी नहीं हो सकी। जाँचें कि स्थानीय ड्राइव जुड़ी हुई है, पढ़ी जा सकती है और उसमें खाली जगह है। फिर कोशिश करें।",
  },
};

export type RecoveryErrorKey = Extract<keyof typeof en, `recovery_${string}`>;

export function recoveryErrorKey(cause: unknown): RecoveryErrorKey {
  const message =
    cause && typeof cause === "object" && "message" in cause
      ? cause.message
      : cause;

  switch (message) {
    case "recovery_source":
    case "recovery_credentials":
    case "recovery_pin":
    case "recovery_attachments":
    case "recovery_database":
    case "recovery_in_use":
    case "recovery_destination":
    case "recovery_sync":
    case "recovery_changed":
      return message;
    default:
      return "recovery_io";
  }
}
