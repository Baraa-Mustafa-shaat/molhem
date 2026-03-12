/**
 * Teachers.js - النسخة النهائية (Full Option)
 * - دعم تعدد المواد (دمج الصلاحيات)
 * - فتح القوائم تلقائياً
 * - تعديل كامل للبيانات
 * - عرض الكود القصير
 */

// ==========================================
// 1. إعدادات المواد (Configuration)
// ==========================================
const SUBJECT_CONFIG = {
    "عربي 1":       { grades: "all" }, // متاح للجميع
    "عربي 2":       { grades: ["11", "12"], branches: ["أدبي", "شرعي"] }, // تخصص
    "رياضيات":      { grades: "all" },
    "إنجليزي":      { grades: "all" },
    "دين":          { grades: "all" },
    "فيزياء":       { grades: ["10", "11", "12"], branches: ["علمي", "صناعي"] }, 
    "كيمياء":       { grades: ["10", "11", "12"], branches: ["علمي"] },
    "أحياء":        { grades: ["10", "11", "12"], branches: ["علمي"] },
    "تاريخ":        { grades: ["11", "12"], branches: ["أدبي"] },
    "جغرافيا":      { grades: ["11", "12"], branches: ["أدبي"] },
    "ثقافة علمية":  { grades: ["11", "12"], branches: ["أدبي"] },
    "تكنولوجيا":    { grades: ["10", "11", "12"], branches: "all" },
    "تعليم أساسي":  { grades: ["1", "2", "3"] },
    "العلوم و الحياة": { grades: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] }
};

const ALL_SUBJECTS = Object.keys(SUBJECT_CONFIG);

// ==========================================
// 2. المتغيرات العامة (State)
// ==========================================
let teacherModal;       // كائن المودال
let tempSchedule = [];  // مصفوفة الجدول الزمني
let selectedSubjects = []; // مصفوفة المواد المختارة (لأن المدرس ممكن يدرس أكثر من مادة)
let currentAllowedBranches = []; // لتخزين الفروع المسموحة حالياً

// ==========================================
// 3. التهيئة عند التحميل (Initialization)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    
    // 1. تهيئة المودال
    const modalEl = document.getElementById('teacherModal');
    if (modalEl) teacherModal = new bootstrap.Modal(modalEl);

    // 2. تهيئة اختيار الوقت (Flatpickr)
    if (typeof flatpickr !== 'undefined') {
        flatpickr(".time-picker", {
            enableTime: true,
            noCalendar: true,
            dateFormat: "H:i",
            time_24hr: false,
            locale: { amPM: ["ص", "م"] }
        });
    }

    // 3. تفعيل البحث واختيار المواد
    setupSubjectSearch();

    // 4. تحميل جدول المدرسين
    fetchTeachers();

    // 5. تفعيل البحث في الجدول
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('keyup', function() {
            const value = this.value.toLowerCase();
            document.querySelectorAll('#teachersTableBody tr').forEach(row => {
                row.style.display = row.innerText.toLowerCase().includes(value) ? '' : 'none';
            });
        });
    }

    // 6. عرض التاريخ الحالي
    const dateEl = document.getElementById('currentDateDisplay');
    if(dateEl) dateEl.innerText = new Date().toLocaleDateString('ar-JO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
});

// ==========================================
// 4. منطق المواد المتعددة (Multi-Subject Logic)
// ==========================================

function setupSubjectSearch() {
    const input = document.getElementById('subjectSearch');
    const dropdown = document.getElementById('subjectDropdown');

    if (!input) return;

    input.addEventListener('input', function() {
        const val = this.value.trim();
        dropdown.innerHTML = '';
        
        if (val.length === 0) { dropdown.style.display = 'none'; return; }

        // إظهار المواد التي تطابق البحث ولم يتم اختيارها مسبقاً
        const filtered = ALL_SUBJECTS.filter(s => s.includes(val) && !selectedSubjects.includes(s));
        
        if (filtered.length > 0) {
            dropdown.style.display = 'block';
            filtered.forEach(sub => {
                const item = document.createElement('div');
                item.className = 'subject-item p-2 border-bottom';
                item.style.cursor = 'pointer';
                item.innerText = sub;
                item.onclick = () => addSubject(sub); // عند الضغط يضيف المادة
                dropdown.appendChild(item);
            });
        } else {
            dropdown.style.display = 'none';
        }
    });

    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });
}


// إضافة مادة للقائمة
function addSubject(subjectName) {
    if (!selectedSubjects.includes(subjectName)) {
        selectedSubjects.push(subjectName);
        renderSelectedSubjects();
        updateStagesLogic(); // تحديث الصفوف بناءً على جميع المواد
    }
    // تنظيف الحقل
    const input = document.getElementById('subjectSearch');
    input.value = '';
    document.getElementById('subjectDropdown').style.display = 'none';
    input.focus();
}

// حذف مادة من القائمة
function removeSubject(subjectName) {
    selectedSubjects = selectedSubjects.filter(s => s !== subjectName);
    renderSelectedSubjects();
    updateStagesLogic(); // إعادة حساب الصلاحيات
}

// رسم "الشبسات" (Badges) للمواد المختارة
function renderSelectedSubjects() {
    const area = document.getElementById('selectedSubjectsArea');
    area.innerHTML = selectedSubjects.map(sub => `
        <div class="badge bg-primary p-2 d-flex align-items-center gap-2 m-1">
            ${sub} <i class="fas fa-times-circle" style="cursor:pointer" onclick="removeSubject('${sub}')"></i>
        </div>
    `).join('');
}

// ==========================================
// 5. منطق الصفوف الذكي (Smart Stages Logic)
// ==========================================

function updateStagesLogic() {
    const wrapper = document.querySelector('.stage-container-wrapper');
    const checkboxes = document.querySelectorAll('.grade-check');
    
    // 1. إذا لم يتم اختيار أي مادة -> قفل كل شيء
    if (selectedSubjects.length === 0) {
        if(wrapper) { wrapper.style.opacity = '0.5'; wrapper.style.pointerEvents = 'none'; }
        
        checkboxes.forEach(chk => {
            chk.checked = false;
            chk.disabled = true;
        });

        // إغلاق جميع الأقسام
        document.querySelectorAll('.accordion-item').forEach(item => item.classList.add('d-none'));
        // إخفاء الفروع
        document.querySelectorAll('select[id^="branch_"]').forEach(s => s.classList.add('d-none'));
        return;
    }

    // تفعيل الواجهة
    if(wrapper) { wrapper.style.opacity = '1'; wrapper.style.pointerEvents = 'auto'; }

    // 2. حساب الصفوف والفروع المسموحة (Union Logic)
    // يعني لو مختار مادة بتفتح (علمي) ومادة بتفتح (أدبي)، بنفتح الاثنين.
    let allowedGradesSet = new Set();
    let allowedBranchesSet = new Set();
    let allowAllBranches = false;

    selectedSubjects.forEach(sub => {
        const config = SUBJECT_CONFIG[sub];
        if (!config) return;

        // تجميع الصفوف
        if (config.grades === "all") {
            ["1","2","3","4","5","6","7","8","9","10","11","12"].forEach(g => allowedGradesSet.add(g));
        } else {
            config.grades.forEach(g => allowedGradesSet.add(g));
        }

        // تجميع الفروع
        if (config.branches === "all") {
            allowAllBranches = true;
        } else if (config.branches) {
            config.branches.forEach(b => allowedBranchesSet.add(b));
        }
    });

    // حفظ الفروع المسموحة لاستخدامها في القائمة المنسدلة
    currentAllowedBranches = allowAllBranches ? ["علمي", "أدبي", "شرعي", "صناعي", "تكنولوجي"] : Array.from(allowedBranchesSet);

    // 3. تفعيل الـ Checkboxes المسموحة فقط
    checkboxes.forEach(chk => {
        const grade = chk.value; 
        const isAllowed = allowedGradesSet.has(grade);
        
        chk.disabled = !isAllowed;
        
        const label = document.querySelector(`label[for="${chk.id}"]`);
        if (label) {
            label.style.textDecoration = isAllowed ? 'none' : 'line-through';
            label.style.opacity = isAllowed ? '1' : '0.5';
        }
        
        if (!isAllowed) {
            chk.checked = false;
            // إخفاء الفرع إذا كان مفتوحاً لهذا الصف
            toggleBranchSelect(chk, `branch_${grade}`); 
        }
    });

    // 4. فتح القوائم (Accordions) تلقائياً
    const stagesMap = {
        'Primary': ['1', '2', '3', '4', '5', '6'],
        'Middle': ['7', '8', '9'],
        'High': ['10', '11', '12']
    };

    for (const [key, grades] of Object.entries(stagesMap)) {
        const collapseId = `collapse${key}`;
        const collapseEl = document.getElementById(collapseId);
        
        if (collapseEl) {
            const accordionItem = collapseEl.closest('.accordion-item');
            // هل يوجد أي صف في هذه المرحلة مسموح به؟
            const hasAllowedGrades = grades.some(g => allowedGradesSet.has(g));

            if (hasAllowedGrades) {
                accordionItem.classList.remove('d-none');
                // فتح القائمة
                new bootstrap.Collapse(collapseEl, { toggle: false }).show();
            } else {
                accordionItem.classList.add('d-none');
                new bootstrap.Collapse(collapseEl, { toggle: false }).hide();
            }
        }
    }
}

// إظهار/إخفاء قائمة الفروع (علمي/أدبي)
function toggleBranchSelect(checkbox, selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;

    if (checkbox.checked && !checkbox.disabled) {
        // إذا كان الصف 11 أو 12 والفروع مسموحة
        if (currentAllowedBranches.length > 0) {
            select.classList.remove('d-none');
            // إعادة تعبئة الخيارات بناءً على المواد المختارة
            select.innerHTML = '<option value="" selected disabled>اختر الفرع...</option>';
            currentAllowedBranches.forEach(br => {
                const opt = document.createElement('option');
                opt.value = br;
                opt.innerText = br;
                select.appendChild(opt);
            });
        } else {
            select.classList.add('d-none'); // لا يوجد فروع محددة (مثل الدين)
        }
    } else {
        select.classList.add('d-none');
        select.value = '';
    }
}

// ==========================================
// 6. إدارة الجدول الزمني (Schedule)
// ==========================================

function addTimeSlot() {
    const selectedDays = [];
    document.querySelectorAll('.day-check:checked').forEach(chk => selectedDays.push(chk.value));
    
    const start = document.getElementById('scheduleStart').value;
    const end = document.getElementById('scheduleEnd').value;

    if (selectedDays.length === 0 || !start || !end) {
        Swal.fire('تنبيه', 'يرجى اختيار يوم واحد ووقت البدء والانتهاء', 'warning');
        return;
    }

    selectedDays.forEach(day => {
        tempSchedule.push({ day, start, end });
    });

    // تنظيف الحقول
    document.querySelectorAll('.day-check').forEach(chk => chk.checked = false);
    document.getElementById('scheduleStart').value = '';
    document.getElementById('scheduleEnd').value = '';

    renderSchedule();
}

function renderSchedule() {
    const container = document.getElementById('scheduleDisplayArea');
    
    if (tempSchedule.length === 0) {
        container.innerHTML = `<div class="text-center text-muted py-3"><p class="small mb-0">لم يتم إضافة أي مواعيد بعد</p></div>`;
        return;
    }

    let html = '<div class="d-flex flex-wrap gap-2">';
    tempSchedule.forEach((slot, index) => {
        html += `
            <div class="badge bg-white text-dark border p-2 d-flex align-items-center shadow-sm">
                <span class="text-primary fw-bold ms-2">${slot.day}</span>
                <span class="small dir-ltr text-muted border-end pe-2 me-2">${slot.start} - ${slot.end}</span>
                <i class="fas fa-times text-danger" style="cursor:pointer" onclick="removeSlot(${index})"></i>
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;
}

function removeSlot(index) {
    tempSchedule.splice(index, 1);
    renderSchedule();
}

// ==========================================
// 7. دوال API (Fetch, Save, Delete, Edit)
// ==========================================

// --- فتح المودال للإضافة ---
function openAddModal() {
    const form = document.getElementById('teacherForm');
    if(form) form.reset();
    
    document.getElementById('tchIdHidden').value = ''; // ID فارغ يعني إضافة
    document.getElementById('modalTitle').innerText = 'إضافة مدرس جديد';
    
    // تصفير الحالة
    selectedSubjects = [];
    renderSelectedSubjects();
    updateStagesLogic(); 
    
    tempSchedule = [];
    renderSchedule();
    
    // إخفاء الأقسام مبدئياً
    document.querySelectorAll('.accordion-item').forEach(item => item.classList.add('d-none'));

    if (teacherModal) teacherModal.show();
}

// --- حفظ البيانات (POST/PUT) ---
async function saveTeacher() {
    const id = document.getElementById('tchIdHidden').value; // جلب الـ ID
    const isEdit = !!id;

    // 1. تجميع البيانات الأساسية
    const firstName = document.getElementById('tchFirstName').value;
    const familyName = document.getElementById('tchFamilyName').value;
    const phone = document.getElementById('tchPhone').value;
    
    if (!firstName || !familyName || !phone || selectedSubjects.length === 0) {
        Swal.fire('بيانات ناقصة', 'يرجى تعبئة الاسم، العائلة، الهاتف، واختيار مادة واحدة على الأقل.', 'warning');
        return;
    }

    // 2. تجميع الصفوف والفروع
    let teachingStages = [];
    let validationError = false;

    document.querySelectorAll('.grade-check:checked').forEach(chk => {
        let stageName = chk.nextElementSibling.innerText; // "الصف 10"
        let val = chk.value; // "10"
        
        // التحقق من الفرع لصف 11 و 12
        if (val === '11' || val === '12') {
            const select = document.getElementById(`branch_${val}`);
            // إذا كانت القائمة ظاهرة، يجب اختيار قيمة
            if (!select.classList.contains('d-none')) {
                if (!select.value) {
                    validationError = true;
                    Swal.fire('خطأ', `يرجى اختيار الفرع لـ ${stageName}`, 'error');
                    return;
                }
                stageName += ` (${select.value})`; // النتيجة: "الصف 11 (علمي)"
            }
        }
        teachingStages.push(stageName);
    });

    if (validationError) return;
    if (teachingStages.length === 0) {
        Swal.fire('تنبيه', 'يرجى اختيار صف دراسي واحد على الأقل', 'warning');
        return;
    }

    // 3. تجهيز الـ Payload
    const payload = {
        firstName: firstName,
        middleName: document.getElementById('tchMiddleName').value,
        lastName: document.getElementById('tchLastName').value,
        familyName: familyName,
        phone: phone,
        whatsappPrefix: document.getElementById('tchWhatsappPrefix').value,
        whatsappNum: document.getElementById('tchWhatsappNum').value,
        specialization: selectedSubjects, // نرسل المصفوفة كما هي
        percentage: document.getElementById('tchPercentage').value || 0,
        notes: document.getElementById('tchNotes').value,
        teachingStages: teachingStages,
        schedule: tempSchedule
    };

    // 4. تحديد الرابط والطريقة
    const url = isEdit ? `/api/teachers/${id}` : '/api/teachers';
    const method = isEdit ? 'PUT' : 'POST';

    // 5. الإرسال
    try {
        Swal.fire({ title: 'جاري الحفظ...', didOpen: () => Swal.showLoading() });

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (response.ok) {
            Swal.fire('تم الحفظ', isEdit ? 'تم تعديل البيانات بنجاح' : 'تم إضافة المدرس بنجاح', 'success');
            if(teacherModal) teacherModal.hide();
            fetchTeachers(); // تحديث الجدول الرئيسي
        } else {
            Swal.fire('خطأ', result.message || 'حدث خطأ في السيرفر', 'error');
        }

    } catch (error) {
        console.error(error);
        Swal.fire('خطأ', 'فشل الاتصال بالسيرفر', 'error');
    }
}

// --- جلب وعرض البيانات (GET All) ---
async function fetchTeachers() {
    const tableBody = document.getElementById('teachersTableBody');
    tableBody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-muted"><i class="fas fa-spinner fa-spin me-2"></i>جاري تحميل البيانات...</td></tr>`;

    try {
        const response = await fetch('/api/teachers');
        if (!response.ok) throw new Error('Server Error');
        
        const teachers = await response.json();
        
        tableBody.innerHTML = '';
        if (teachers.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-muted">لا يوجد مدرسين مضافين</td></tr>`;
            return;
        }

        teachers.forEach((t, i) => {
            // تنسيق الصفوف
            let stages = t.tch_teaching_stages || '';
            if (Array.isArray(stages)) stages = stages.join('، ');
            
            const fullName = `${t.tch_first_name} ${t.tch_middle_name || ''} ${t.tch_family_name || ''}`;
            const displayCode = t.tch_code || '---'; // عرض الكود القصير

            const row = `
                <tr>
                    <td class="fw-bold text-muted small">${i + 1}</td>
                    <td>
                        <div class="d-flex align-items-center">
                            <div class="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold me-2" style="width: 40px; height: 40px;">
                                ${t.tch_first_name.charAt(0)}
                            </div>
                            <div>
                                <h6 class="mb-0 fw-bold">${fullName}</h6>
                                <span class="badge bg-secondary bg-opacity-10 text-secondary border-0" style="font-size: 0.75rem;">${displayCode}</span>
                            </div>
                        </div>
                    </td>
                    <td><span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">${t.tch_specialization || '-'}</span></td>
                    <td class="small text-truncate" style="max-width: 200px;" title="${stages}">${stages}</td>
                    <td dir="ltr" class="text-end fw-bold font-monospace">${t.tch_phone_primary}</td>
                    <td class="text-center fw-bold text-success">${t.tch_agreed_percentage || 0}%</td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-outline-primary me-1" onclick="editTeacher('${t.tch_id}')" title="تعديل">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" onclick="deleteTeacher('${t.tch_id}')" title="أرشفة">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </td>
                </tr>
            `;
            tableBody.insertAdjacentHTML('beforeend', row);
        });

    } catch (err) {
        console.error(err);
        tableBody.innerHTML = `<tr><td colspan="7" class="text-center text-danger">خطأ في الاتصال بالسيرفر</td></tr>`;
    }
}

// ==========================================
// دالة جلب بيانات المدرس وتعبئة الفورم (Edit Mode)
// ==========================================
async function editTeacher(id) {
    try {
        Swal.fire({ title: 'جاري جلب البيانات...', didOpen: () => Swal.showLoading() });
        
        const response = await fetch(`/api/teachers/${id}`);
        if (!response.ok) throw new Error('Teacher not found');
        
        const data = await response.json();
        Swal.close();

        // 1. فتح المودال وتصفير البيانات
        openAddModal(); 
        document.getElementById('modalTitle').innerText = 'تعديل بيانات المدرس';
        document.getElementById('tchIdHidden').value = data.tch_id;

        // 2. تعبئة البيانات الشخصية
        document.getElementById('tchFirstName').value = data.tch_first_name;
        document.getElementById('tchMiddleName').value = data.tch_middle_name || '';
        document.getElementById('tchLastName').value = data.tch_last_name;
        document.getElementById('tchFamilyName').value = data.tch_family_name;
        document.getElementById('tchPhone').value = data.tch_phone_primary;
        document.getElementById('tchPercentage').value = data.tch_agreed_percentage;
        document.getElementById('tchNotes').value = data.tch_notes || '';

        // معالجة الواتساب
        const secPhone = data.tch_phone_secondary || '';
        if (secPhone.startsWith('00972')) {
            document.getElementById('tchWhatsappPrefix').value = '+972';
            document.getElementById('tchWhatsappNum').value = secPhone.replace('00972', '');
        } else if (secPhone.startsWith('00970')) {
            document.getElementById('tchWhatsappPrefix').value = '+970';
            document.getElementById('tchWhatsappNum').value = secPhone.replace('00970', '');
        } else {
             document.getElementById('tchWhatsappNum').value = secPhone;
        }

        // 3. تعبئة المواد (Subjects) - خطوة مهمة جداً لفتح الصفوف
        const specs = data.tch_specialization || '';
        selectedSubjects = Array.isArray(specs) ? specs : specs.split(',').filter(s => s);
        renderSelectedSubjects();
        
        // **هام:** تحديث المنطق لفتح الـ Checkboxes المسموحة قبل تعبئتها
        updateStagesLogic(); 

        // 4. تعبئة الصفوف (Stages) - الحل الجذري للمشكلة هنا
        setTimeout(() => {
            // أحياناً البيانات تأتي كنص JSON، نحولها لمصفوفة
            let stages = data.tch_teaching_stages;
            if (typeof stages === 'string') {
                try { stages = JSON.parse(stages); } catch(e) { stages = []; }
            }
            if (!Array.isArray(stages)) stages = [];

            console.log('الصفوف القادمة من الداتا بيز:', stages); // للتأكد في الكونسول

            stages.forEach(st => {
                // تنظيف النص لاستخراج الرقم الصافي
                // مثال: "الصف 5" -> "5"
                // مثال: "توجيهي (12) (علمي)" -> "12" و "علمي"
                
                let gradeVal = '';
                let branchVal = '';

                if (st.includes('(')) {
                    // حالة الفروع (11 و 12)
                    const parts = st.split(' (');
                    // الجزء الأول هو الرقم
                    gradeVal = parts[0].replace(/[^0-9]/g, ''); // احذف أي شيء ليس رقماً
                    // الجزء الثاني هو الفرع
                    branchVal = parts[1].replace(')', '').replace('(', '').trim();
                } else {
                    // حالة الصفوف العادية (1-10)
                    gradeVal = st.replace(/[^0-9]/g, ''); // استخرج الرقم فقط "5"
                }

                // حالة خاصة: أحياناً التوجيهي يخزن كنص بدون رقم، نعالجه
                if (st.includes('توجيهي') && !gradeVal) gradeVal = '12';

                console.log(`محاولة تعليم الصف: ${gradeVal} الفرع: ${branchVal}`);

                // البحث عن الـ Checkbox
                const chk = document.getElementById(`gr_${gradeVal}`);
                
                if (chk) {
                    // إزالة الـ disabled مؤقتاً لضمان التعليم (احتياط)
                    chk.disabled = false;
                    chk.checked = true;

                    // التأكد من أن القسم (Accordion) مفتوح
                    const accordionItem = chk.closest('.accordion-item');
                    if(accordionItem) accordionItem.classList.remove('d-none');

                    // تفعيل الفرع
                    if ((gradeVal === '11' || gradeVal === '12') && branchVal) {
                        toggleBranchSelect(chk, `branch_${gradeVal}`);
                        const sel = document.getElementById(`branch_${gradeVal}`);
                        if(sel) sel.value = branchVal;
                    }
                }
            });
        }, 100); // زدنا الوقت قليلاً لضمان تحميل العناصر

        // 5. تعبئة الجدول الزمني
        if (data.availability) {
            tempSchedule = data.availability.map(s => ({
                day: s.avl_day_of_week,
                start: s.avl_start_time.substring(0, 5),
                end: s.avl_end_time.substring(0, 5)
            }));
            renderSchedule();
        }

    } catch (error) {
        console.error('Error loading teacher:', error);
        Swal.fire('خطأ', 'فشل تحميل بيانات المدرس', 'error');
    }
}

// --- حذف (أرشفة) مدرس ---
async function deleteTeacher(id) {
    const result = await Swal.fire({
        title: 'أرشفة المدرس؟',
        text: "سيتم إخفاء المدرس من القائمة ولكن ستبقى بياناته المالية محفوظة.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'نعم، أرشفة',
        cancelButtonText: 'إلغاء'
    });

    if (result.isConfirmed) {
        try {
            const response = await fetch(`/api/teachers/${id}`, { method: 'DELETE' });
            const data = await response.json();
            
            if (response.ok) {
                Swal.fire('تم!', data.message, 'success');
                fetchTeachers();
            } else {
                Swal.fire('خطأ', data.message, 'error');
            }
        } catch (e) {
            Swal.fire('خطأ', 'فشل الاتصال', 'error');
        }
    }
}

const sidebar = document.getElementById('sidebar');
const brandLogo = document.getElementById('brandLogo');
const mainContent = document.querySelector('.main-content');

brandLogo.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
});


const logoutBtn = document.getElementById('logoutBtn');

if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
        e.preventDefault(); // منع الانتقال التلقائي

        Swal.fire({
            title: 'هل تريد الخروج؟',
            text: 'سيتم مسح كافة البيانات المسجلة والخروج من النظام.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، خروج',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            reverseButtons: true // عشان الترتيب العربي (إلغاء على اليمين وتأكيد على اليسار)
        }).then((result) => {
            if (result.isConfirmed) {
                // 1. مسح اللوكال ستورج بالكامل
                localStorage.clear();
                
                // 2. مسح السيشن ستورج (احتياطاً لو بتستخدمه)
                sessionStorage.clear();

                // 3. التوجه للرابط الأساسي اللي حددته
                window.location.href = 'http://localhost:3000/Mulhem_Education_Center/login';
            }
        });
    });
}