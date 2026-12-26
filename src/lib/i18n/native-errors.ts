import type { SupportedLocale } from "./types";
import { bindCatalog, type Catalog } from "./ui";

// The Rust command boundary returns one of these keys in its message field.
const NATIVE_ERRORS = {
  unexpected: [
    "The operation could not be completed. Try again.",
    "L’action n’a pas pu aboutir. Réessayez.",
    "No se pudo completar la operación. Vuelve a intentarlo.",
    "تعذّر إكمال العملية. حاول مرة أخرى.",
    "Hatua hii haikuweza kukamilika. Jaribu tena.",
    "कार्रवाई पूरी नहीं हो सकी। फिर कोशिश करें।",
  ],
  desktop_required: [
    "Open 900Project in the desktop app to work with local files.",
    "Ouvrez 900Project dans l’application de bureau pour utiliser les fichiers locaux.",
    "Abre 900Project en la aplicación de escritorio para trabajar con archivos locales.",
    "افتح 900Project في تطبيق سطح المكتب للعمل مع الملفات المحلية.",
    "Fungua 900Project katika programu ya kompyuta ili kutumia faili za ndani.",
    "स्थानीय फ़ाइलों के साथ काम करने के लिए 900Project का डेस्कटॉप ऐप खोलें।",
  ],
  workspace_not_open: [
    "Open a workspace before continuing.",
    "Ouvrez un espace de travail avant de continuer.",
    "Abre un espacio de trabajo para continuar.",
    "افتح مساحة عمل للمتابعة.",
    "Fungua eneo la kazi kabla ya kuendelea.",
    "आगे बढ़ने से पहले कोई कार्यक्षेत्र खोलें।",
  ],
  workspace_locked: [
    "Unlock the workspace to continue.",
    "Déverrouillez l’espace de travail pour continuer.",
    "Desbloquea el espacio de trabajo para continuar.",
    "أزل قفل مساحة العمل للمتابعة.",
    "Fungua kufuli la eneo la kazi ili kuendelea.",
    "आगे बढ़ने के लिए कार्यक्षेत्र का लॉक खोलें।",
  ],
  workspace_exists: [
    "A workspace already exists at that location. Open it or choose a new file name.",
    "Un espace de travail existe déjà à cet emplacement. Ouvrez-le ou choisissez un nouveau nom de fichier.",
    "Ya hay un espacio de trabajo en esa ubicación. Ábrelo o elige un nombre de archivo nuevo.",
    "توجد مساحة عمل في هذا الموقع بالفعل. افتحها أو اختر اسم ملف جديدًا.",
    "Tayari kuna eneo la kazi mahali hapo. Lifungue au chagua jina jipya la faili.",
    "उस स्थान पर पहले से एक कार्यक्षेत्र है। उसे खोलें या फ़ाइल के लिए नया नाम चुनें।",
  ],
  workspace_path_required: [
    "Choose a workspace file.",
    "Choisissez un fichier d’espace de travail.",
    "Elige un archivo de espacio de trabajo.",
    "اختر ملف مساحة العمل.",
    "Chagua faili ya eneo la kazi.",
    "कार्यक्षेत्र की फ़ाइल चुनें।",
  ],
  workspace_missing: [
    "The workspace file could not be found. Choose the file again and check that its drive is connected.",
    "Le fichier de l’espace de travail est introuvable. Sélectionnez-le de nouveau et vérifiez que son lecteur est connecté.",
    "No se encontró el archivo del espacio de trabajo. Vuelve a seleccionarlo y comprueba que la unidad esté conectada.",
    "لم يُعثر على ملف مساحة العمل. اختر الملف مرة أخرى وتأكد من توصيل محرك الأقراص الذي يحتوي عليه.",
    "Faili ya eneo la kazi haikupatikana. Ichague tena na uhakikishe hifadhi yake imeunganishwa.",
    "कार्यक्षेत्र की फ़ाइल नहीं मिली। पक्का करें कि उसकी ड्राइव जुड़ी है और फ़ाइल फिर से चुनें।",
  ],
  workspace_unreadable: [
    "The workspace could not be read. Check the encryption setting and passphrase. If they are correct, verify a backup and restore it to a new file.",
    "Impossible de lire l’espace de travail. Vérifiez le réglage de chiffrement et la phrase secrète. S’ils sont corrects, vérifiez une sauvegarde et restaurez-la dans un nouveau fichier.",
    "No se pudo leer el espacio de trabajo. Comprueba el ajuste de cifrado y la contraseña. Si son correctos, verifica una copia de seguridad y restáurala en un archivo nuevo.",
    "تعذّرت قراءة مساحة العمل. تحقّق من إعداد التشفير وعبارة المرور. إذا كانا صحيحين، فتحقّق من نسخة احتياطية واستعدها إلى ملف جديد.",
    "Eneo la kazi halikuweza kusomwa. Hakiki mpangilio wa usimbaji fiche na kaulisiri. Ikiwa ni sahihi, hakiki nakala rudufu na uirejeshe kwenye faili mpya.",
    "कार्यक्षेत्र पढ़ा नहीं जा सका। एन्क्रिप्शन सेटिंग और पासफ़्रेज़ जाँचें। अगर दोनों सही हैं, तो बैकअप की जाँच करें और उसे नई फ़ाइल में बहाल करें।",
  ],
  workspace_busy: [
    "The workspace or backup is in use. Close it in other 900Project windows, then try again.",
    "L’espace de travail ou la sauvegarde est en cours d’utilisation. Fermez-le dans les autres fenêtres de 900Project, puis réessayez.",
    "El espacio de trabajo o la copia de seguridad está en uso. Ciérralo en las demás ventanas de 900Project y vuelve a intentarlo.",
    "مساحة العمل أو النسخة الاحتياطية قيد الاستخدام. أغلقها في نوافذ 900Project الأخرى وحاول مرة أخرى.",
    "Eneo la kazi au nakala rudufu inatumika. Ifunge katika madirisha mengine ya 900Project, kisha ujaribu tena.",
    "कार्यक्षेत्र या बैकअप इस्तेमाल में है। उसे 900Project की बाकी विंडो में बंद करें, फिर कोशिश करें।",
  ],
  workspace_reopen: [
    "The workspace changed while it was opening. Open it again.",
    "L’espace de travail a changé pendant son ouverture. Ouvrez-le de nouveau.",
    "El espacio de trabajo cambió mientras se abría. Vuelve a abrirlo.",
    "تغيّرت مساحة العمل أثناء فتحها. افتحها مرة أخرى.",
    "Eneo la kazi lilibadilika lilipokuwa likifunguliwa. Lifungue tena.",
    "खुलते समय कार्यक्षेत्र बदल गया। उसे फिर से खोलें।",
  ],
  workspace_unsupported: [
    "This app version cannot open the workspace format. Try a newer version of 900Project.",
    "Cette version de l’application ne peut pas ouvrir ce format d’espace de travail. Essayez une version plus récente de 900Project.",
    "Esta versión de la aplicación no puede abrir el formato del espacio de trabajo. Prueba con una versión más reciente de 900Project.",
    "لا يدعم هذا الإصدار تنسيق مساحة العمل. جرّب إصدارًا أحدث من 900Project.",
    "Toleo hili halitumii umbizo la eneo hili la kazi. Jaribu toleo jipya zaidi la 900Project.",
    "ऐप का यह संस्करण इस फ़ॉर्मैट का कार्यक्षेत्र नहीं खोल सकता। 900Project का नया संस्करण इस्तेमाल करके देखें।",
  ],
  workspace_migration_blocked: [
    "Recurring tasks in this older workspace prevent an automatic upgrade. Keep the original workspace and its attachments. If you have another backup, verify it before restoring a copy.",
    "Les tâches récurrentes de cet ancien espace de travail empêchent sa mise à niveau automatique. Conservez l’espace d’origine et ses pièces jointes. Si vous avez une autre sauvegarde, vérifiez-la avant d’en restaurer une copie.",
    "Las tareas recurrentes de este espacio de trabajo antiguo impiden su actualización automática. Conserva el espacio original y sus archivos adjuntos. Si tienes otra copia de seguridad, verifícala antes de restaurar una copia.",
    "تمنع المهام المتكررة في مساحة العمل القديمة هذه ترقيتها تلقائيًا. احتفظ بمساحة العمل الأصلية ومرفقاتها. إذا كانت لديك نسخة احتياطية أخرى، فتحقّق منها قبل استعادة نسخة منها.",
    "Kazi zinazojirudia katika eneo hili la zamani la kazi zinazuia usasishaji wa kiotomatiki. Hifadhi eneo la kazi la awali pamoja na viambatisho vyake. Ikiwa una nakala nyingine rudufu, ithibitishe kabla ya kurejesha nakala.",
    "इस पुराने कार्यक्षेत्र के दोहराए जाने वाले कार्यों की वजह से इसे अपने आप अपग्रेड नहीं किया जा सकता। मूल कार्यक्षेत्र और उसके अटैचमेंट सुरक्षित रखें। अगर दूसरा बैकअप है, तो उसकी कॉपी बहाल करने से पहले उसे जाँचें।",
  ],
  passphrase_required: [
    "Enter the passphrase for the encrypted workspace.",
    "Saisissez la phrase secrète de l’espace de travail chiffré.",
    "Introduce la contraseña del espacio de trabajo cifrado.",
    "أدخل عبارة مرور مساحة العمل المشفّرة.",
    "Weka kaulisiri ya eneo la kazi lililosimbwa kwa njia fiche.",
    "एन्क्रिप्ट किए गए कार्यक्षेत्र का पासफ़्रेज़ डालें।",
  ],
  pin_incorrect: [
    "Incorrect workspace PIN. Check it and try again.",
    "Le code PIN de l’espace de travail est incorrect. Vérifiez-le, puis réessayez.",
    "El PIN del espacio de trabajo es incorrecto. Compruébalo y vuelve a intentarlo.",
    "رمز PIN لمساحة العمل غير صحيح. تحقّق منه وحاول مرة أخرى.",
    "PIN ya eneo la kazi si sahihi. Ihakiki kisha ujaribu tena.",
    "कार्यक्षेत्र का पिन गलत है। जाँचकर फिर कोशिश करें।",
  ],
  pin_required: [
    "Enter a PIN to enable the workspace lock.",
    "Saisissez un code PIN pour activer le verrouillage de l’espace de travail.",
    "Introduce un PIN para activar el bloqueo del espacio de trabajo.",
    "أدخل رمز PIN لتفعيل قفل مساحة العمل.",
    "Weka PIN ili kuwasha kufuli la eneo la kazi.",
    "कार्यक्षेत्र का लॉक चालू करने के लिए पिन डालें।",
  ],
  pin_current_required: [
    "Enter the correct current PIN to change the lock settings.",
    "Saisissez le code PIN actuel pour modifier les réglages de verrouillage.",
    "Introduce el PIN actual correcto para cambiar la configuración de bloqueo.",
    "أدخل رمز PIN الحالي الصحيح لتغيير إعدادات القفل.",
    "Weka PIN sahihi ya sasa ili kubadilisha mipangilio ya kufuli.",
    "लॉक सेटिंग बदलने के लिए अभी का सही पिन डालें।",
  ],
  invalid_input: [
    "The operation could not use the submitted details. Check your entries and try again.",
    "Impossible d’utiliser les informations saisies pour cette action. Vérifiez votre saisie, puis réessayez.",
    "No se pudo completar la operación con los datos introducidos. Revísalos y vuelve a intentarlo.",
    "تعذّر تنفيذ العملية باستخدام البيانات المدخلة. راجعها وحاول مرة أخرى.",
    "Hatua hii haikuweza kutumia taarifa ulizoweka. Zikague kisha ujaribu tena.",
    "दी गई जानकारी से कार्रवाई पूरी नहीं हो सकी। जानकारी जाँचें और फिर कोशिश करें।",
  ],
  required_field: [
    "Fill in all required fields and try again.",
    "Renseignez tous les champs obligatoires, puis réessayez.",
    "Completa todos los campos obligatorios y vuelve a intentarlo.",
    "املأ جميع الحقول المطلوبة وحاول مرة أخرى.",
    "Jaza sehemu zote zinazohitajika, kisha ujaribu tena.",
    "सभी ज़रूरी फ़ील्ड भरें और फिर कोशिश करें।",
  ],
  output_required: [
    "Choose where to save the exported file.",
    "Choisissez où enregistrer le fichier exporté.",
    "Elige dónde guardar el archivo exportado.",
    "اختر مكان حفظ الملف المُصدَّر.",
    "Chagua mahali pa kuhifadhi faili utakayohamisha.",
    "एक्सपोर्ट की गई फ़ाइल सहेजने की जगह चुनें।",
  ],
  nonnegative_required: [
    "Enter zero or a positive number.",
    "Saisissez zéro ou un nombre positif.",
    "Introduce cero o un número positivo.",
    "أدخل صفرًا أو عددًا موجبًا.",
    "Weka sifuri au namba kubwa kuliko sifuri.",
    "शून्य या उससे बड़ी संख्या डालें।",
  ],
  working_days_required: [
    "Select at least one working day.",
    "Sélectionnez au moins un jour ouvré.",
    "Selecciona al menos un día laborable.",
    "اختر يوم عمل واحدًا على الأقل.",
    "Chagua angalau siku moja ya kazi.",
    "कम से कम एक कार्यदिवस चुनें।",
  ],
  invalid_date: [
    "Enter a valid calendar date.",
    "Saisissez une date valide.",
    "Introduce una fecha válida.",
    "أدخل تاريخًا صالحًا.",
    "Weka tarehe halali.",
    "मान्य तारीख डालें।",
  ],
  dates_out_of_order: [
    "Set the due date offset equal to or greater than the start date offset.",
    "Saisissez un décalage d’échéance supérieur ou égal au décalage du début.",
    "Introduce un desfase del vencimiento igual o mayor que el desfase de inicio.",
    "اضبط إزاحة تاريخ الاستحقاق لتساوي إزاحة تاريخ البدء أو تزيد عليها.",
    "Weka tofauti ya siku za tarehe ya mwisho iwe sawa na au kubwa kuliko tofauti ya siku za kuanza.",
    "नियत तारीख का अंतर शुरुआत के अंतर के बराबर या उससे ज़्यादा रखें।",
  ],
  invalid_recurrence: [
    "Choose a valid, positive interval for the recurring task.",
    "Choisissez un intervalle de répétition valide et supérieur à zéro.",
    "Elige un intervalo de repetición válido y mayor que cero.",
    "اختر فاصلًا زمنيًا صالحًا وأكبر من صفر للمهمة المتكررة.",
    "Chagua muda halali ulio zaidi ya sifuri kati ya marudio ya kazi.",
    "दोहराए जाने वाले कार्य के लिए शून्य से बड़ा मान्य अंतराल चुनें।",
  ],
  recurrence_interval_too_large: [
    "The repeat interval is too large. Enter a smaller number.",
    "L’intervalle de répétition est trop grand. Saisissez un nombre plus petit.",
    "El intervalo de repetición es demasiado grande. Introduce un número menor.",
    "الفاصل الزمني للتكرار كبير جدًا. أدخل عددًا أصغر.",
    "Muda kati ya marudio ni mrefu sana. Weka namba ndogo zaidi.",
    "दोहराव का अंतराल बहुत बड़ा है। छोटी संख्या डालें।",
  ],
  recurrence_frequency: [
    "Choose a daily, weekly or monthly repeat frequency.",
    "Choisissez une répétition quotidienne, hebdomadaire ou mensuelle.",
    "Elige una frecuencia diaria, semanal o mensual.",
    "اختر تكرارًا يوميًا أو أسبوعيًا أو شهريًا.",
    "Chagua marudio ya kila siku, kila wiki au kila mwezi.",
    "दैनिक, साप्ताहिक या मासिक दोहराव चुनें।",
  ],
  recurrence_date_range: [
    "The recurring task generates a date outside the supported range. Change the next run date, shorten the repeat interval, or bring the date offsets closer to zero.",
    "La tâche récurrente produit une date hors de la plage autorisée. Modifiez la prochaine date d’exécution, raccourcissez l’intervalle de répétition ou rapprochez les décalages de date de zéro.",
    "La tarea recurrente genera una fecha fuera del intervalo admitido. Cambia la fecha de la próxima ejecución, acorta el intervalo de repetición o acerca los desfases de fechas a cero.",
    "تنتج عن المهمة المتكررة قيمة تاريخ خارج النطاق المدعوم. غيّر تاريخ التنفيذ التالي أو قلّل الفاصل الزمني للتكرار أو اجعل إزاحات التواريخ أقرب إلى الصفر.",
    "Kazi inayojirudia inasababisha tarehe iliyo nje ya kipindi kinachoruhusiwa. Badilisha tarehe inayofuata ya kuunda kazi, punguza muda kati ya marudio au sogeza tofauti za tarehe karibu na sifuri.",
    "दोहराए जाने वाले कार्य की कोई तारीख मान्य सीमा से बाहर पड़ रही है। अगले निष्पादन की तारीख बदलें, दोहराव का अंतराल घटाएँ या शुरुआत और नियत तारीख के अंतर को शून्य के करीब लाएँ।",
  ],
  record_missing: [
    "The selected item is no longer available. Refresh the view and select it again.",
    "L’élément sélectionné n’est plus disponible. Actualisez la vue, puis sélectionnez-le de nouveau.",
    "El elemento seleccionado ya no está disponible. Actualiza la vista y vuelve a seleccionarlo.",
    "لم يعد العنصر المحدد متاحًا. حدّث العرض واختره مرة أخرى.",
    "Kipengee ulichochagua hakipatikani tena. Onyesha upya orodha, kisha ukichague tena.",
    "चुना गया आइटम अब उपलब्ध नहीं है। सूची रीफ़्रेश करें और फिर से चुनें।",
  ],
  project_scope: [
    "Choose related items from the same project.",
    "Choisissez des éléments associés appartenant au même projet.",
    "Elige elementos relacionados del mismo proyecto.",
    "اختر عناصر مرتبطة من المشروع نفسه.",
    "Chagua vipengee vinavyohusiana kutoka mradi mmoja.",
    "एक ही प्रोजेक्ट से जुड़े आइटम चुनें।",
  ],
  task_cycle: [
    "This change would create a loop between tasks. Choose a different task.",
    "Cette modification créerait une boucle entre les tâches. Choisissez une autre tâche.",
    "Este cambio crearía un ciclo entre las tareas. Elige otra tarea.",
    "سيؤدي هذا التغيير إلى إنشاء حلقة بين المهام. اختر مهمة أخرى.",
    "Badiliko hili lingeunda mzunguko wa uhusiano kati ya kazi. Chagua kazi tofauti.",
    "इस बदलाव से कार्यों के बीच एक चक्र बन जाएगा। कोई दूसरा कार्य चुनें।",
  ],
  task_depth: [
    "This task is nested too deeply. Move it to a higher level.",
    "Cette tâche est imbriquée à un niveau trop profond. Déplacez-la vers un niveau supérieur.",
    "La tarea está en un nivel demasiado profundo. Muévela a un nivel superior.",
    "هذه المهمة متداخلة على مستوى عميق جدًا. انقلها إلى مستوى أعلى.",
    "Kazi hii imewekwa ndani ya kazi nyingine kwa viwango vingi sana. Ihamishe hadi kiwango cha juu zaidi.",
    "यह कार्य बहुत नीचे के स्तर पर है। इसे ऊपर के स्तर पर ले जाएँ।",
  ],
  dependency_exists: [
    "These tasks already have a dependency.",
    "Ces tâches sont déjà liées par une dépendance.",
    "Ya existe una dependencia entre estas tareas.",
    "توجد تبعية بين هاتين المهمتين بالفعل.",
    "Tayari kuna utegemezi kati ya kazi hizi.",
    "इन कार्यों के बीच पहले से निर्भरता है।",
  ],
  timer_stop_first: [
    "Stop the active timer before continuing.",
    "Arrêtez le chronomètre en cours avant de continuer.",
    "Detén el temporizador activo antes de continuar.",
    "أوقف المؤقّت النشط للمتابعة.",
    "Simamisha kipima muda kinachoendelea kabla ya kuendelea.",
    "आगे बढ़ने से पहले चल रहा टाइमर रोकें।",
  ],
  timer_unavailable: [
    "This timer action is unavailable. Check the current timer state.",
    "Cette action n’est pas disponible pour le chronomètre. Vérifiez son état.",
    "Esta acción no está disponible para el temporizador. Comprueba su estado.",
    "هذا الإجراء غير متاح للمؤقّت. تحقّق من حالته.",
    "Hatua hii haipatikani kwa kipima muda. Angalia hali yake ya sasa.",
    "टाइमर पर यह कार्रवाई उपलब्ध नहीं है। उसकी मौजूदा स्थिति जाँचें।",
  ],
  database_error: [
    "The workspace database could not complete the operation. Reopen the workspace and try again.",
    "La base de données n’a pas pu terminer l’action. Rouvrez l’espace de travail, puis réessayez.",
    "La base de datos no pudo completar la operación. Vuelve a abrir el espacio de trabajo e inténtalo de nuevo.",
    "تعذّر إكمال العملية في قاعدة البيانات. أعد فتح مساحة العمل وحاول مرة أخرى.",
    "Hifadhidata haikuweza kukamilisha hatua hii. Fungua tena eneo la kazi, kisha ujaribu tena.",
    "डेटाबेस कार्रवाई पूरी नहीं कर सका। कार्यक्षेत्र फिर से खोलें और कोशिश करें।",
  ],
  file_error: [
    "The file operation failed. Check that the drive is connected and that you can access the file or folder.",
    "L’opération sur le fichier a échoué. Vérifiez que le lecteur est connecté et que vous avez accès au fichier ou au dossier.",
    "No se pudo completar la operación con el archivo. Comprueba que la unidad esté conectada y que puedas acceder al archivo o la carpeta.",
    "تعذّرت العملية على الملف. تأكد من توصيل محرك الأقراص ومن قدرتك على الوصول إلى الملف أو المجلد.",
    "Hatua ya kushughulikia faili haikukamilika. Hakikisha hifadhi imeunganishwa na unaweza kufikia faili au folda.",
    "फ़ाइल पर कार्रवाई पूरी नहीं हुई। जाँचें कि ड्राइव जुड़ी है और आपको फ़ाइल या फ़ोल्डर की अनुमति है।",
  ],
  file_permission: [
    "Permission to access the file or folder was denied. Check its permissions or choose another location.",
    "L’accès au fichier ou au dossier a été refusé. Vérifiez les autorisations ou choisissez un autre emplacement.",
    "Se denegó el acceso al archivo o la carpeta. Comprueba los permisos o elige otra ubicación.",
    "رُفض الوصول إلى الملف أو المجلد. تحقّق من الأذونات أو اختر موقعًا آخر.",
    "Ruhusa ya kufikia faili au folda imekataliwa. Angalia ruhusa zake au chagua mahali pengine.",
    "फ़ाइल या फ़ोल्डर खोलने की अनुमति नहीं मिली। अनुमतियाँ जाँचें या दूसरी जगह चुनें।",
  ],
  file_missing: [
    "The file or folder could not be found. Select it again and check that its drive is connected.",
    "Le fichier ou le dossier est introuvable. Sélectionnez-le de nouveau et vérifiez que son lecteur est connecté.",
    "No se encontró el archivo o la carpeta. Vuelve a seleccionarlo y comprueba que la unidad esté conectada.",
    "لم يُعثر على الملف أو المجلد. اختره مرة أخرى وتأكد من توصيل محرك الأقراص.",
    "Faili au folda haikupatikana. Ichague tena na uhakikishe hifadhi yake imeunganishwa.",
    "फ़ाइल या फ़ोल्डर नहीं मिला। पक्का करें कि उसकी ड्राइव जुड़ी है और उसे फिर से चुनें।",
  ],
  file_exists: [
    "A file or folder already exists at that location. Choose a new name.",
    "Un fichier ou un dossier existe déjà à cet emplacement. Choisissez un nouveau nom.",
    "Ya hay un archivo o una carpeta en esa ubicación. Elige un nombre nuevo.",
    "يوجد ملف أو مجلد في هذا الموقع بالفعل. اختر اسمًا جديدًا.",
    "Tayari kuna faili au folda mahali hapo. Chagua jina jipya.",
    "उस स्थान पर पहले से कोई फ़ाइल या फ़ोल्डर है। नया नाम चुनें।",
  ],
  storage_full: [
    "There is not enough space on the drive. Free some space or choose another location.",
    "L’espace est insuffisant sur le lecteur. Libérez de l’espace ou choisissez un autre emplacement.",
    "No hay espacio suficiente en la unidad. Libera espacio o elige otra ubicación.",
    "لا توجد مساحة كافية على محرك الأقراص. أفرغ بعض المساحة أو اختر موقعًا آخر.",
    "Nafasi katika hifadhi haitoshi. Ondoa faili zisizohitajika au chagua mahali pengine.",
    "ड्राइव में पर्याप्त जगह नहीं है। कुछ जगह खाली करें या दूसरी जगह चुनें।",
  ],
  backup_destination: [
    "Choose a new backup file name in a writable folder.",
    "Choisissez un nouveau nom pour la sauvegarde dans un dossier accessible en écriture.",
    "Elige un nombre nuevo para la copia de seguridad en una carpeta con permiso de escritura.",
    "اختر اسمًا جديدًا لملف النسخة الاحتياطية في مجلد قابل للكتابة.",
    "Chagua jina jipya la faili ya nakala rudufu katika folda unayoweza kuandikia.",
    "लिखने की अनुमति वाले फ़ोल्डर में बैकअप के लिए नया फ़ाइल नाम चुनें।",
  ],
  bundle_invalid: [
    "This project bundle could not be read or verified. Select a complete export and try again.",
    "Impossible de lire ou de vérifier ce paquet de projet. Sélectionnez un export complet, puis réessayez.",
    "No se pudo leer o verificar este paquete de proyecto. Selecciona una exportación completa y vuelve a intentarlo.",
    "تعذّرت قراءة حزمة المشروع أو التحقق منها. اختر ملف تصدير كاملًا وحاول مرة أخرى.",
    "Kifurushi hiki cha mradi hakikuweza kusomwa au kuthibitishwa. Chagua kifurushi kamili kilichohamishwa, kisha ujaribu tena.",
    "यह प्रोजेक्ट बंडल पढ़ा या जाँचा नहीं जा सका। पूरा एक्सपोर्ट चुनें और फिर कोशिश करें।",
  ],
  bundle_unsupported: [
    "This version of 900Project does not support the bundle format. Try a compatible export or a newer app version.",
    "Cette version de 900Project ne prend pas en charge le format du paquet. Essayez un export compatible ou une version plus récente de l’application.",
    "Esta versión de 900Project no admite el formato del paquete. Prueba con una exportación compatible o una versión más reciente de la aplicación.",
    "لا يدعم هذا الإصدار من 900Project تنسيق الحزمة. جرّب ملف تصدير متوافقًا أو إصدارًا أحدث من التطبيق.",
    "Toleo hili la 900Project halitumii umbizo la kifurushi hiki. Jaribu kifurushi kinachooana au toleo jipya zaidi la programu.",
    "900Project का यह संस्करण बंडल का फ़ॉर्मैट नहीं खोल सकता। संगत एक्सपोर्ट या ऐप का नया संस्करण इस्तेमाल करके देखें।",
  ],
  bundle_too_large: [
    "This project bundle exceeds the import size limit. Choose a smaller export.",
    "Ce paquet de projet dépasse la taille maximale autorisée à l’importation. Choisissez un export plus petit.",
    "Este paquete de proyecto supera el tamaño máximo de importación. Elige una exportación más pequeña.",
    "تتجاوز حزمة المشروع الحد الأقصى لحجم الاستيراد. اختر ملف تصدير أصغر.",
    "Kifurushi hiki cha mradi kinazidi ukubwa unaoruhusiwa kuingizwa. Chagua kifurushi kidogo zaidi.",
    "यह प्रोजेक्ट बंडल इंपोर्ट की आकार सीमा से बड़ा है। छोटा एक्सपोर्ट चुनें।",
  ],
  import_changed: [
    "The conflict selections no longer match the available records. Import the bundle again and review the conflicts.",
    "Les choix de résolution ne correspondent plus aux éléments disponibles. Importez de nouveau le paquet, puis vérifiez les conflits.",
    "Las opciones de resolución ya no coinciden con los registros disponibles. Vuelve a importar el paquete y revisa los conflictos.",
    "لم تعد اختيارات حل التعارضات تطابق السجلات المتاحة. أعد استيراد الحزمة وراجع التعارضات.",
    "Chaguo za kutatua migongano hazilingani tena na rekodi zinazopatikana. Ingiza kifurushi tena na ukague migongano.",
    "टकराव सुलझाने के विकल्प अब उपलब्ध रिकॉर्ड से मेल नहीं खाते। बंडल फिर से इंपोर्ट करें और टकरावों की समीक्षा करें।",
  ],
  attachment_source_required: [
    "Choose a local file to attach.",
    "Choisissez un fichier local à joindre.",
    "Elige un archivo local para adjuntarlo.",
    "اختر ملفًا محليًا لإرفاقه.",
    "Chagua faili ya ndani ya kuambatisha.",
    "अटैच करने के लिए स्थानीय फ़ाइल चुनें।",
  ],
  attachment_missing: [
    "The attachment file could not be found. Check the original file or the workspace’s attachments folder.",
    "Le fichier joint est introuvable. Vérifiez le fichier d’origine ou le dossier des pièces jointes de l’espace de travail.",
    "No se encontró el archivo adjunto. Comprueba el archivo original o la carpeta de adjuntos del espacio de trabajo.",
    "لم يُعثر على الملف المرفق. تحقّق من الملف الأصلي أو من مجلد مرفقات مساحة العمل.",
    "Faili iliyoambatishwa haikupatikana. Angalia faili ya awali au folda ya viambatisho vya eneo la kazi.",
    "अटैचमेंट की फ़ाइल नहीं मिली। मूल फ़ाइल या कार्यक्षेत्र का अटैचमेंट फ़ोल्डर जाँचें।",
  ],
  attachment_invalid: [
    "The attachment could not be verified. Use the original file or a complete backup.",
    "Impossible de vérifier la pièce jointe. Utilisez le fichier d’origine ou une sauvegarde complète.",
    "No se pudo verificar el archivo adjunto. Usa el archivo original o una copia de seguridad completa.",
    "تعذّر التحقق من المرفق. استخدم الملف الأصلي أو نسخة احتياطية كاملة.",
    "Kiambatisho hakikuweza kuthibitishwa. Tumia faili ya awali au nakala rudufu kamili.",
    "अटैचमेंट की पुष्टि नहीं हो सकी। मूल फ़ाइल या पूरा बैकअप इस्तेमाल करें।",
  ],
  attachment_open_failed: [
    "The desktop could not open the attachment or its folder. Check that you have an app for this file type.",
    "Impossible d’ouvrir la pièce jointe ou son dossier sur cet ordinateur. Vérifiez qu’une application est installée pour ce type de fichier.",
    "El sistema no pudo abrir el archivo adjunto ni su carpeta. Comprueba que tengas una aplicación para ese tipo de archivo.",
    "تعذّر فتح المرفق أو مجلده. تأكّد من وجود تطبيق يدعم نوع هذا الملف.",
    "Kompyuta haikuweza kufungua kiambatisho au folda yake. Hakikisha una programu inayoweza kufungua aina hii ya faili.",
    "अटैचमेंट या उसका फ़ोल्डर नहीं खुल सका। जाँचें कि आपके पास इस तरह की फ़ाइल खोलने वाला ऐप है।",
  ],
  attachment_preview_unavailable: [
    "This attachment is no longer available for preview. Import the bundle again to refresh the review.",
    "L’aperçu de cette pièce jointe n’est plus disponible. Importez de nouveau le paquet pour actualiser la comparaison.",
    "La vista previa de este adjunto ya no está disponible. Vuelve a importar el paquete para actualizar la revisión.",
    "لم تعد معاينة هذا المرفق متاحة. أعد استيراد الحزمة لتحديث المراجعة.",
    "Hakikisho la kiambatisho hiki halipatikani tena. Ingiza kifurushi tena ili kusasisha ukaguzi.",
    "इस अटैचमेंट का पूर्वावलोकन अब उपलब्ध नहीं है। समीक्षा रीफ़्रेश करने के लिए बंडल फिर से इंपोर्ट करें।",
  ],
  update_check_failed: [
    "Could not check for updates. Check your internet connection and try again.",
    "Impossible de rechercher des mises à jour. Vérifiez votre connexion Internet, puis réessayez.",
    "No se pudieron buscar actualizaciones. Comprueba tu conexión a Internet e inténtalo de nuevo.",
    "تعذّر البحث عن تحديثات. تحقّق من اتصالك بالإنترنت وحاول مرة أخرى.",
    "Haikuwezekana kutafuta masasisho. Hakikisha umeunganishwa kwenye intaneti, kisha ujaribu tena.",
    "अपडेट की जाँच नहीं हो सकी। इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।",
  ],
  update_install_failed: [
    "Could not download or install the update. Check your internet connection and available disk space, then try again.",
    "Impossible de télécharger ou d’installer la mise à jour. Vérifiez votre connexion Internet et l’espace disque disponible, puis réessayez.",
    "No se pudo descargar o instalar la actualización. Comprueba tu conexión a Internet y el espacio disponible, y vuelve a intentarlo.",
    "تعذّر تنزيل التحديث أو تثبيته. تحقّق من اتصالك بالإنترنت ومن المساحة المتاحة على القرص، ثم حاول مرة أخرى.",
    "Sasisho halikuweza kupakuliwa au kusakinishwa. Angalia muunganisho wa intaneti na nafasi iliyobaki katika hifadhi, kisha ujaribu tena.",
    "अपडेट डाउनलोड या इंस्टॉल नहीं हो सका। इंटरनेट कनेक्शन और डिस्क में खाली जगह जाँचें, फिर कोशिश करें।",
  ],
  update_disabled: [
    "Updates are unavailable in this installation of 900Project.",
    "Les mises à jour ne sont pas disponibles dans cette installation de 900Project.",
    "Las actualizaciones no están disponibles en esta instalación de 900Project.",
    "التحديثات غير متاحة في هذا التثبيت من 900Project.",
    "Masasisho hayapatikani katika usakinishaji huu wa 900Project.",
    "900Project के इस इंस्टॉलेशन में अपडेट उपलब्ध नहीं हैं।",
  ],
  update_refresh: [
    "The selected update is no longer available. Check for updates again.",
    "La mise à jour sélectionnée n’est plus disponible. Recherchez les mises à jour de nouveau.",
    "La actualización seleccionada ya no está disponible. Vuelve a buscar actualizaciones.",
    "لم يعد التحديث المحدد متاحًا. ابحث عن التحديثات مرة أخرى.",
    "Sasisho ulilochagua halipatikani tena. Tafuta masasisho tena.",
    "चुना गया अपडेट अब उपलब्ध नहीं है। अपडेट के लिए फिर से जाँचें।",
  ],
} satisfies Catalog;

type NativeErrorKey = keyof typeof NATIVE_ERRORS;

const LEGACY_KEYS: Readonly<Record<string, NativeErrorKey>> = {
  "workspace is not open": "workspace_not_open",
  "workspace is locked": "workspace_locked",
  "encrypted workspaces require a passphrase": "passphrase_required",
  "invalid input: incorrect workspace pin": "pin_incorrect",
  "wrong passphrase": "workspace_unreadable",
};

function legacyKey(message: string): NativeErrorKey {
  const lower = message.toLowerCase();
  if (Object.hasOwn(LEGACY_KEYS, lower)) return LEGACY_KEYS[lower];
  if (lower.startsWith("900project needs the tauri desktop runtime"))
    return "desktop_required";
  if (lower.startsWith("workspace path already exists: "))
    return "workspace_exists";
  if (
    lower.startsWith("database error: file is not a database") ||
    lower.startsWith("database error: database disk image is malformed")
  ) {
    return "workspace_unreadable";
  }
  if (lower.startsWith("database error: ")) return "database_error";
  if (lower.startsWith("io error: ")) return "file_error";
  if (lower.startsWith("invalid input: ")) return "invalid_input";
  return "unexpected";
}

export function displayError(cause: unknown, locale: SupportedLocale): string {
  const value =
    typeof cause === "object" && cause !== null && "message" in cause
      ? cause.message
      : cause;
  if (typeof value !== "string")
    return bindCatalog(NATIVE_ERRORS, locale)("unexpected");
  const key = Object.hasOwn(NATIVE_ERRORS, value)
    ? (value as NativeErrorKey)
    : legacyKey(value);
  return bindCatalog(NATIVE_ERRORS, locale)(key);
}
