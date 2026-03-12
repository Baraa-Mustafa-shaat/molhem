const API_URL = 'http://localhost:3000/api';
let paymentModal = null; // مودال الطالب
let teacherPayModalInstance = null; // مودال المدرس
let expenseModalInstance = null;

document.addEventListener('DOMContentLoaded', () => {
    const modalElem = document.getElementById('payModal');
    if (modalElem) {
        paymentModal = new bootstrap.Modal(modalElem);
    }
    
    const tchModalElem = document.getElementById('payTeacherModal');
    if (tchModalElem) {
        teacherPayModalInstance = new bootstrap.Modal(tchModalElem);
    }

    const expModalElem = document.getElementById('expenseModal');
    if (expModalElem) {
        expenseModalInstance = new bootstrap.Modal(expModalElem);
    }

    loadGlobalStats();
    loadStudentFinance();
    loadTeacherSettlements();
    loadFinanceLogs();
    setupEventListeners();
});

function formatCurrency(num) {
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(num) + ' ₪';
}

function animateNumber(id, endValue) {
    const el = document.getElementById(id);
    if (el) el.innerText = formatCurrency(endValue);
}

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

function showError(msg) {
    Swal.fire({ title: 'خطأ!', text: msg, icon: 'error', toast: true, position: 'top-end', showConfirmButton: false, timer: 3000 });
}

async function loadGlobalStats() {
    try {
        const res = await fetch(`${API_URL}/finance/global-stats`);
        const data = await res.json();
        
        animateNumber('totalIncome', data.income || 0);
        animateNumber('totalExpenses', data.expenses || 0);
        animateNumber('totalStudentDebts', data.student_debts || 0); 
        
        const netProfit = parseFloat(data.income || 0) - parseFloat(data.expenses || 0);
        const profitEl = document.getElementById('netProfit');
        if (profitEl) {
            profitEl.innerText = formatCurrency(netProfit);
            profitEl.closest('.stat-card').style.background = netProfit < 0 ? 'var(--danger-gradient)' : 'var(--dark-gradient)';
        }
    } catch (e) {
        showError("فشل تحميل الإحصائيات العامة");
    }
}

async function loadStudentFinance() {
    const tbody = document.getElementById('studentFinanceBody');
    if (!tbody) return;

    try {
        const res = await fetch(`${API_URL}/finance/student-accounts`);
        const data = await res.json();
        
        tbody.innerHTML = data.map(s => {
            const remaining = parseFloat(s.total_due) - parseFloat(s.total_paid);
            let statusBadge = remaining <= 0 
                ? '<span class="badge-pay status-paid">مكتمل</span>' 
                : '<span class="badge-pay status-debt">متبقي</span>';

            return `
                <tr>
                    <td class="text-end">
                        <div class="fw-bold text-dark">${s.std_name}</div>
                        <small class="text-muted">ID: ${s.std_id.split('-')[0]}</small>
                    </td>
                    <td><span class="badge bg-primary-subtle text-primary border px-2">${s.crs_title}</span></td>
                    <td class="text-center fw-bold">${formatCurrency(s.total_due)}</td>
                    <td class="text-center text-success fw-bold">${formatCurrency(s.total_paid)}</td>
                    <td class="text-center">
                        <span class="${remaining > 0 ? 'text-danger fw-800' : 'text-muted'}">${formatCurrency(remaining)}</span>
                    </td>
                    <td class="text-center">${statusBadge}</td>
                    <td class="text-center">
                        <div class="d-flex gap-2 justify-content-center">
                            ${remaining > 0 
                                ? `<button class="btn btn-sm btn-primary rounded-pill px-3" 
                                    onclick="openStudentPayModal('${s.inv_id}', '${s.std_name}', ${remaining}, '${s.inv_due_date}', '${s.crs_title}', ${s.enr_agreed_price || 0})">قبض</button>`
                                : `<button class="btn btn-sm btn-outline-success rounded-circle" disabled><i class="fas fa-check"></i></button>`
                            }
                        </div>
                    </td>
                </tr>`;
        }).join('');
    } catch (e) {
        console.error(e);
    }
}

function openStudentPayModal(invId, studentName, remainingAmount, invDueDate, courseTitle, monthlyPrice) {
    if (!paymentModal) return;

    const fields = {
        payInvId: invId,
        payStudentName: studentName,
        payStudentNameDisplay: studentName,
        payAmount: remainingAmount,
        payCurrentDueDate: invDueDate,
        payCourseTitle: courseTitle,
        payCourseDisplay: courseTitle,
        payTotalRemaining: remainingAmount,
        payMonthlyPrice: monthlyPrice,
        payMethod: 'cash',
        payBankAccountName: '',
        payNotes: ''
    };

    for (const id in fields) {
        const elem = document.getElementById(id);
        if (elem) {
            if (elem.tagName === 'INPUT' || elem.tagName === 'SELECT' || elem.tagName === 'TEXTAREA') {
                elem.value = fields[id];
            } else {
                elem.innerText = fields[id];
            }
        }
    }

    toggleBankField();
    paymentModal.show();
}

function toggleBankField() {
    const methodElem = document.getElementById('payMethod');
    const bankDiv = document.getElementById('bankAccountDiv');
    if (!methodElem || !bankDiv) return;
    
    if (methodElem.value === 'bank_transfer') {
        bankDiv.classList.remove('d-none');
    } else {
        bankDiv.classList.add('d-none');
    }
}

async function processStudentPayment() {
    // 1. جلب العناصر من الصفحة
    const elAmount = document.getElementById('payAmount');
    const elDebt = document.getElementById('payTotalRemaining');
    const elMonthly = document.getElementById('payMonthlyPrice');
    const elDueDate = document.getElementById('payCurrentDueDate');

    // دالة تنظيف الأرقام
    const cleanNumber = (val) => {
        if (!val) return 0;
        let cleaned = val.toString().replace(/[^\d.-]/g, ''); 
        return parseFloat(cleaned) || 0;
    };

    const amountPaid = cleanNumber(elAmount.value);
    const debt = cleanNumber(elDebt.value || elDebt.innerText);
    const monthlyPrice = cleanNumber(elMonthly.value || elMonthly.innerText);
    const currentDueDateStr = elDueDate.value || elDueDate.innerText;

    // جلب بيانات المستخدم من الـ LocalStorage
    const currentUserId = localStorage.getItem('userId');
    const staffName = localStorage.getItem('userName') || 'المحاسب المسؤول'; 

    // التحقق من صحة المبلغ المدفوع
    if (amountPaid <= 0) {
        Swal.fire('تنبيه', 'يرجى إدخال مبلغ دفع صحيح', 'warning');
        return;
    }

    // 2. معالجة التاريخ الحالي
    let dateObj;
    let dateParts = currentDueDateStr.split(/[-/T ]/);
    if (dateParts[0].length === 4) {
        dateObj = new Date(currentDueDateStr);
    } else {
        dateObj = new Date(`${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`);
    }
    
    let nextDueDate = new Date(dateObj);
    nextDueDate.setHours(12, 0, 0, 0); 

    // 3. --- المنطق الجديد والمعدل لحساب تاريخ الاستحقاق القادم ---
    let monthsToAdd = 0;

    if (amountPaid >= debt && debt > 0) {
        // إذا دفع المبلغ المطلوب كاملاً أو أكثر، نرحل التاريخ شهراً واحداً مبدئياً
        monthsToAdd = 1;

        // ثم نحسب إذا كان هناك فائض يغطي شهوراً إضافية أخرى
        let surplus = amountPaid - debt;
        if (surplus > 0 && monthlyPrice > 0) {
            monthsToAdd += Math.floor(surplus / monthlyPrice);
        }
    } 
    // حالة إذا كان الطالب لا يوجد عليه دين حالي ودفع مبلغاً جديداً مقدماً
    else if (debt <= 0 && amountPaid > 0 && monthlyPrice > 0) {
        monthsToAdd = Math.floor(amountPaid / monthlyPrice);
    }

    // تطبيق الإضافة على التاريخ
    if (monthsToAdd > 0) {
        nextDueDate.setMonth(nextDueDate.getMonth() + monthsToAdd);
    }
    // --------------------------------------------------------

    const nextDueDateFormatted = nextDueDate.toLocaleDateString('ar-EG');
    const nextDueDateISO = nextDueDate.toISOString().split('T')[0];

    // التحقق من طريقة الدفع
    const method = document.getElementById('payMethod').value;
    const bankName = document.getElementById('payBankAccountName').value.trim();
    if (method === 'bank_transfer' && !bankName) {
        Swal.fire('تنبيه', 'يرجى إدخال اسم الحساب المُرسل منه الحوالة', 'warning');
        return;
    }

    // 4. --- تعبئة الوصل قبل التحويل لصورة ---
    const receiptId = 'REC-' + Date.now().toString().slice(-6);
    
    if (document.getElementById('recId')) document.getElementById('recId').innerText = receiptId;
    if (document.getElementById('recDate')) document.getElementById('recDate').innerText = new Date().toLocaleDateString('ar-EG');
    if (document.getElementById('recName')) document.getElementById('recName').innerText = document.getElementById('payStudentName').value;
    if (document.getElementById('recStaffName')) document.getElementById('recStaffName').innerText = staffName;
    if (document.getElementById('recCourses')) document.getElementById('recCourses').innerText = document.getElementById('payCourseTitle').value;
    
    if (document.getElementById('recAmount')) document.getElementById('recAmount').innerText = amountPaid.toFixed(2) + " ₪";
    if (document.getElementById('recRemaining')) {
        const remaining = Math.max(0, debt - amountPaid);
        document.getElementById('recRemaining').innerText = remaining.toFixed(2) + " ₪";
    }
    if (document.getElementById('recNextDue')) document.getElementById('recNextDue').innerText = nextDueDateFormatted;
    
    const bankInfo = document.getElementById('recBankInfo');
    if (method === 'bank_transfer' && bankInfo) {
        bankInfo.style.display = 'block';
        if (document.getElementById('recSenderAccount')) {
            document.getElementById('recSenderAccount').innerText = `(حوالة بنكية - حساب: ${bankName})`;
        }
    } else if (bankInfo) {
        bankInfo.style.display = 'none';
    }

    // 5. الحفظ والرفع للسيرفر
    Swal.fire({ title: 'جاري الحفظ والطباعة...', didOpen: () => Swal.showLoading() });
    
    try {
        const canvas = await html2canvas(document.getElementById('receiptContainer'), { scale: 2, useCORS: true });
        const imgData = canvas.toDataURL('image/jpeg', 0.8);

        const response = await fetch(`${API_URL}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                inv_id: document.getElementById('payInvId').value,
                amount: amountPaid,
                method: method,
                notes: document.getElementById('payNotes')?.value || "",
                collected_by: currentUserId,
                receiptImageBase64: imgData,
                studentName: document.getElementById('payStudentName').value,
                receiptId: receiptId,
                bankAccountName: bankName,
                nextDueDate: nextDueDateISO
            })
        });

        const result = await response.json();
        if (result.success) {
            await Swal.fire({ 
                icon: 'success', 
                title: 'تمت العملية', 
                text: `تم الحفظ بنجاح. الاستحقاق القادم: ${nextDueDateFormatted}` 
            });
            location.reload();
        } else {
            throw new Error(result.message);
        }
    } catch (error) {
        console.error(error);
        Swal.fire('خطأ', 'حدث خطأ أثناء المعالجة: ' + error.message, 'error');
    }
}

async function loadTeacherSettlements() {
    const tbody = document.getElementById('teacherSettlementBody');
    if (!tbody) return;

    try {
        const res = await fetch(`${API_URL}/finance/teacher-settlements`);
        const data = await res.json();
        
        // منع الخطأ إذا كانت البيانات ليست مصفوفة (في حال وجود خطأ من السيرفر)
        if (!Array.isArray(data)) {
            console.error("Server returned error:", data.error);
            return;
        }

        tbody.innerHTML = data.map(t => {
            // 1. حسابات المبالغ
            const teacherAmount = (parseInt(t.student_count || 0) * parseFloat(t.student_price || 0)) * (parseFloat(t.tch_percentage || 0) / 100);
            const isPaid = (t.pay_status === 'paid');

            // 2. تنسيق حالة الدورة (Finished / Active)
            let statusBadge = '';
            if (t.ofr_status === 'active') {
                statusBadge = '<span class="badge rounded-pill bg-success-subtle text-success border border-success-subtle px-2">مستمرة</span>';
            } else {
                statusBadge = '<span class="badge rounded-pill bg-secondary-subtle text-secondary border border-secondary-subtle px-2">منتهية</span>';
            }

            // 3. تنسيق نوع الدورة (ذكور / إناث / مختلط)
            let genderBadge = '';
            const g = (t.ofr_target_gender || '').toLowerCase();
            if (g === 'm' || g === 'male') {
                genderBadge = '<span class="badge bg-primary-subtle text-primary border border-primary-subtle px-2">ذكور</span>';
            } else if (g === 'f' || g === 'female') {
                genderBadge = '<span class="badge bg-danger-subtle text-danger border border-danger-subtle px-2">إناث</span>';
            } else {
                genderBadge = '<span class="badge bg-info-subtle text-info border border-info-subtle px-2">مختلط</span>';
            }

            return `
                <tr>
                    <td class="text-end">
                        <div class="fw-bold">${t.teacher_name}</div>
                        <small class="text-muted">ID: ${t.tch_id.substring(0,8)}</small>
                    </td>
                    <td>
                        <div class="fw-bold mb-1">${t.crs_title}</div>
                        <div class="d-flex gap-1">${statusBadge} ${genderBadge}</div>
                    </td>
                    <td class="text-center fw-bold">${t.student_price} ₪</td>
                    <td class="text-center">
                        <span class="fs-6 fw-bold">${t.student_count}</span><br>
                        <small class="text-muted">طالب/ة</small>
                    </td>
                    <td class="text-center"><span class="badge bg-dark rounded-pill">${t.tch_percentage}%</span></td>
                    <td class="text-center fw-bold text-success" style="font-size: 1.1rem;">
                        ${teacherAmount.toFixed(2)} ₪
                    </td>
                    <td class="text-center">
                        <button class="btn btn-sm rounded-pill px-4 ${isPaid ? 'btn-dark' : 'btn-primary shadow-sm'}" 
                                onclick="openTeacherPayModal('${t.tch_id}', '${t.teacher_name}', '${t.crs_title}', ${teacherAmount}, '${t.student_count}', '${t.tch_percentage}', '${t.pay_status}')">
                            ${isPaid ? '<i class="fas fa-check-circle me-1"></i> تم الصرف' : 'صرف الراتب'}
                        </button>
                    </td>
                </tr>`;
        }).join('');
    } catch (e) { 
        console.error("Fetch error:", e);
    }
}


// متغيرات عامة لتخزين بيانات المدرس الحالي
let currentPayoutData = {};

function openTeacherPayModal(tchId, name, course, amount, studentCount, percentage, status) {
    // 1. المنع الفوري إذا كان الراتب مصروفاً
    if (status === 'paid') {
        Swal.fire({
            icon: 'info',
            title: 'ي ورد.. هذا الراتب مصروف!',
            text: `الأستاذ/ة ${name} استلم راتب شهر ${new Date().getMonth() + 1} لهذه الدورة مسبقاً.`,
            confirmButtonText: 'تمام',
            confirmButtonColor: '#333' // لون أسود ليتناسب مع الزر
        });
        return; // إنهاء الدالة فوراً وعدم فتح المودال
    }

    // 2. إذا لم يكن مصروفاً، نكمل الإجراءات الطبيعية
    currentPayoutData = { tchId, name, course, amount, studentCount, percentage };
    
    document.getElementById('modalTchName').innerText = name;
    document.getElementById('modalCrsTitle').innerText = course;
    document.getElementById('modalStudentCount').innerText = studentCount || 0;
    document.getElementById('modalPercentageDisplay').innerText = percentage || 0;
    document.getElementById('modalMonthDisplay').innerText = (new Date().getMonth() + 1) + "/" + new Date().getFullYear();
    document.getElementById('modalDateDisplay').innerText = new Date().toLocaleDateString('ar-EG');
    document.getElementById('modalTotalAmountDisplay').innerText = amount + " ₪";
    document.getElementById('modalPayerName').innerText = localStorage.getItem('userName') || 'المحاسب';

    // تصفير المدخلات الافتراضية
    document.getElementById('inputCash').value = amount;
    document.getElementById('inputBank').value = 0;
    document.getElementById('inputSender').value = '';
    document.getElementById('inputReceiver').value = '';
    
    updateLiveReceipt();
    
    // فتح المودال
    const myModal = new bootstrap.Modal(document.getElementById('teacherPayoutModal'));
    myModal.show();
}

function updateLiveReceipt() {
    const total = parseFloat(currentPayoutData.amount).toFixed(2);
    const cash = parseFloat(document.getElementById('inputCash').value || 0).toFixed(2);
    const bank = parseFloat(document.getElementById('inputBank').value || 0).toFixed(2);
    
    const sum = (parseFloat(cash) + parseFloat(bank)).toFixed(2);
    const btn = document.getElementById('btnConfirmPay');
    const msg = document.getElementById('payoutValidationMsg');

    if (sum !== total) {
        msg.innerText = `❌ المجموع ${sum} != المستحق ${total}`;
        btn.disabled = true;
        btn.className = "btn btn-danger btn-sm px-4"; // تغيير لون الزر للتحذير
    } else {
        msg.innerText = "✅ المبالغ متطابقة";
        btn.disabled = false;
        btn.className = "btn btn-success btn-sm px-4";
    }
}



// دالة التحقق من المبالغ (تستدعى عند كل إدخال)
function validatePayoutAmounts() {
    const total = parseFloat(document.getElementById('modalTotalAmount').value) || 0;
    const cash = parseFloat(document.getElementById('modalCashAmount').value) || 0;
    const bank = parseFloat(document.getElementById('modalBankAmount').value) || 0;
    
    const bankArea = document.getElementById('bankDetailsArea');
    const statusMsg = document.getElementById('payoutStatusMsg');
    const confirmBtn = document.getElementById('confirmPayoutBtn');

    // 1. التحكم في ظهور حقول البنك
    if (bank > 0) {
        bankArea.style.display = 'flex';
    } else {
        bankArea.style.display = 'none';
        document.getElementById('modalSenderAcc').value = '';
        document.getElementById('modalReceiverAcc').value = '';
    }

    // 2. التحقق من المبالغ السالبة
    if (cash < 0 || bank < 0) {
        statusMsg.className = "mt-3 alert alert-danger text-center fw-bold";
        statusMsg.innerText = "❌ خطأ: لا يمكن إدخال مبالغ سالبة!";
        confirmBtn.disabled = true;
        return;
    }

    // 3. التحقق من مجموع المبالغ (يجب أن يساوي الإجمالي تماماً)
    const currentSum = cash + bank;
    const diff = total - currentSum;

    if (currentSum > total) {
        statusMsg.className = "mt-3 alert alert-danger text-center fw-bold";
        statusMsg.innerText = `❌ خطأ: المجموع (${currentSum}) أكبر من المستحق (${total})`;
        confirmBtn.disabled = true;
    } else if (currentSum < total) {
        statusMsg.className = "mt-3 alert alert-warning text-center fw-bold";
        statusMsg.innerText = `⚠️ متبقي توزيع: ${diff.toFixed(2)} ₪ ليتطابق مع الإجمالي`;
        confirmBtn.disabled = true;
    } else {
        // المبالغ صحيحة ومساوية للإجمالي
        statusMsg.className = "mt-3 alert alert-success text-center fw-bold";
        statusMsg.innerText = "✅ المبالغ متطابقة ومكتملة";
        confirmBtn.disabled = false;
    }
}

async function processTeacherPayout() {
    // 1. جلب القيم من مدخلات الـ Modal (Footer)
    const elCash = document.getElementById('inputCash');
    const elBank = document.getElementById('inputBank');
    const elSender = document.getElementById('inputSender');
    const elReceiver = document.getElementById('inputReceiver');

    const cash = parseFloat(elCash.value) || 0;
    const bank = parseFloat(elBank.value) || 0;
    const sender = elSender.value.trim();
    const receiver = elReceiver.value.trim();
    
    // المبلغ الإجمالي المطلوب (من البيانات المخزنة عند فتح المودال)
    const totalRequired = parseFloat(currentPayoutData.amount);

    // 2. الفحص الأمني للمبالغ
    const currentSum = cash + bank;
    if (Math.abs(currentSum - totalRequired) > 0.01) {
        Swal.fire('خطأ في الحسبة', `المجموع (${currentSum}) لا يساوي المستحق (${totalRequired})`, 'error');
        return;
    }

    // فحص بيانات البنك إذا وجد مبلغ بنكي
    if (bank > 0 && (!sender || !receiver)) {
        Swal.fire('بيانات ناقصة', 'يرجى إدخال اسم الحساب المرسل والمستقبل للمبلغ البنكي.', 'warning');
        return;
    }

    try {
        Swal.fire({ title: 'جاري تجهيز السند والأرشفة...', didOpen: () => Swal.showLoading() });

        // 3. --- تحديث الـ HTML الخاص بالسند (Capture Area) قبل التصوير ---
        
        // تحديث التاريخ ورقم السند
        const receiptId = 'PAY-' + Date.now().toString().slice(-6);
        document.getElementById('modalIdDisplay').innerText = receiptId;
        document.getElementById('modalDateDisplay').innerText = new Date().toLocaleDateString('ar-EG');

        // تحديث بيانات المعلم والدورة (تأكد من وجودها في currentPayoutData)
        document.getElementById('modalTchName').innerText = currentPayoutData.name;
        document.getElementById('modalTotalAmountDisplay').innerText = totalRequired;
        document.getElementById('modalCrsTitle').innerText = currentPayoutData.course;
        document.getElementById('modalStudentCount').innerText = currentPayoutData.studentCount || '0';
        document.getElementById('modalPercentageDisplay').innerText = currentPayoutData.percentage || '0';
        document.getElementById('modalMonthDisplay').innerText = `${new Date().getMonth() + 1}/${new Date().getFullYear()}`;
        document.getElementById('modalPayerName').innerText = localStorage.getItem('userName') || 'المحاسب المسؤول';

        // --- تحديث طريقة الصرف (كاش / بنك) ---
        const payoutModeElem = document.getElementById('payoutModeText');
        const bankDetailsLine = document.getElementById('bankDetailsLine');

        if (cash > 0 && bank > 0) {
            payoutModeElem.innerText = `مزيج: نقدي (${cash} ₪) + تطبيق (${bank} ₪)`;
            bankDetailsLine.style.display = 'block';
        } else if (cash > 0) {
            payoutModeElem.innerText = "نقدي (كاش)";
            bankDetailsLine.style.display = 'none';
        } else {
            payoutModeElem.innerText = "تحويل تطبيق/بنك كامل";
            bankDetailsLine.style.display = 'block';
        }

        // تحديث أسماء الحسابات في السند
        document.getElementById('receiptSender').innerText = sender || '---';
        document.getElementById('receiptReceiver').innerText = receiver || '---';

        // 4. --- التقاط صورة السند ---
        const captureArea = document.getElementById('receiptCaptureArea');
        // ننتظر قليلاً للتأكد من أن الـ DOM تم تحديثه
        await new Promise(resolve => setTimeout(resolve, 100)); 
        
        const canvas = await html2canvas(captureArea, { 
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff" 
        });
        const base64Image = canvas.toDataURL('image/jpeg', 0.9);

        // 5. إرسال البيانات للسيرفر
        const payload = {
            teacher_id: currentPayoutData.tchId,
            teacher_name: currentPayoutData.name,
            course_title: currentPayoutData.course,
            total_amount: totalRequired,
            cash_amount: cash,
            bank_amount: bank,
            sender_acc: sender,
            receiver_acc: receiver,
            month_year: `${new Date().getMonth() + 1}-${new Date().getFullYear()}`,
            payer_name: localStorage.getItem('userName') || 'المحاسب',
            receiptId: receiptId,
            receiptImageBase64: base64Image
        };

        const res = await fetch(`${API_URL}/finance/pay-teacher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await res.json();

        if (result.success) {
            await Swal.fire({
                icon: 'success',
                title: 'تمت العملية بنجاح',
                text: 'تم صرف المستحقات وحفظ صورة السند في الأرشيف.'
            });
            // إغلاق المودال وتحديث الصفحة
            const modalElem = document.getElementById('teacherPayoutModal');
            const modalInstance = bootstrap.Modal.getInstance(modalElem);
            if (modalInstance) modalInstance.hide();
            location.reload(); 
        } else {
            throw new Error(result.message);
        }

    } catch (e) {
        console.error("Payout Error:", e);
        Swal.fire('خطأ في المعالجة', e.message, 'error');
    }
}

async function processTeacherPayment() {
    const data = {
        teacher_id: document.getElementById('pay_tch_id').value,
        course_title: document.getElementById('pay_crs_title').value,
        total_amount: parseFloat(document.getElementById('pay_total_amount').value),
        cash_amount: parseFloat(document.getElementById('cash_amount').value),
        bank_amount: parseFloat(document.getElementById('bank_amount').value),
        sender_acc: document.getElementById('sender_acc').value,
        receiver_acc: document.getElementById('receiver_acc').value,
        date: new Date().toISOString()
    };

    try {
        const res = await fetch(`${API_URL}/finance/pay-teacher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        const result = await res.json();
        if (res.ok) {
            Swal.fire('تم الصرف', 'تم تسجيل العملية بنجاح', 'success').then(() => location.reload());
        } else {
            Swal.fire('فشل العملية', result.message || 'خطأ غير معروف', 'error');
        }
    } catch (e) {
        Swal.fire('خطأ', 'تعذر الاتصال بالسيرفر', 'error');
    }
}


async function submitTeacherPayment() {
    const amount = document.getElementById('payoutAmount').value;
    const notes = document.getElementById('payoutNotes')?.value || '';
    const date = new Date().toISOString().split('T')[0];
    const recordedBy = localStorage.getItem('userId');

    if (!amount || amount <= 0) {
        Swal.fire('تنبيه', 'يرجى إدخال مبلغ صحيح', 'warning');
        return;
    }

    try {
        Swal.fire({ title: 'جاري معالجة الصرف...', didOpen: () => Swal.showLoading() });

        const response = await fetch(`${API_URL}/finance/pay-teacher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tch_id: currentPayoutData.tchId,
                amount: amount,
                course_title: currentPayoutData.course,
                notes: notes,
                recorded_by: recordedBy,
                date: date
            })
        });

        const result = await response.json();

        if (result.success) {
            await Swal.fire('تم بنجاح', `تم صرف مبلغ ${amount} ₪ للمدرس ${currentPayoutData.name}`, 'success');
            location.reload(); // تحديث الصفحة لرؤية النتائج
        } else {
            throw new Error(result.message);
        }
    } catch (error) {
        console.error(error);
        Swal.fire('خطأ', 'فشلت عملية الصرف: ' + error.message, 'error');
    }
}

async function optimizedPayment() {
    // 1. جمع البيانات مع التحقق الأولي
    const amount = parseFloat(document.getElementById('cash_amount').value) || 0;
    if (amount <= 0) {
        return Swal.fire('تنبيه', 'يرجى إدخال مبلغ صحيح', 'warning');
    }

    try {
        // 2. إظهار حالة التحميل
        Swal.fire({ title: 'جاري المعالجة...', didOpen: () => Swal.showLoading() });

        // 3. إرسال الطلب
        const response = await fetch(`${API_URL}/finance/pay-teacher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                teacher_id: document.getElementById('pay_tch_id').value,
                amount: amount,
                // ... بقية البيانات التي تحتاجها
                date: new Date().toISOString()
            })
        });

        const result = await response.json();

        if (response.ok && result.success) {
            await Swal.fire('تم بنجاح', 'تم تسجيل العملية', 'success');
            location.reload();
        } else {
            throw new Error(result.message || 'فشل في العملية');
        }
    } catch (error) {
        Swal.fire('خطأ', error.message, 'error');
    }
}

function calculateSplit(isBankChanged = false) {
    const total = parseFloat(document.getElementById('pay_total_amount').value);
    const cashInput = document.getElementById('cash_amount');
    const bankInput = document.getElementById('bank_amount');
    const bankDetails = document.getElementById('bankDetails');

    if (isBankChanged) {
        cashInput.value = (total - parseFloat(bankInput.value || 0)).toFixed(2);
    } else {
        bankInput.value = (total - parseFloat(cashInput.value || 0)).toFixed(2);
    }

    if (parseFloat(bankInput.value) > 0) {
        bankDetails.classList.remove('d-none');
    } else {
        bankDetails.classList.add('d-none');
    }
}



async function loadFinanceLogs() {
    const tbody = document.getElementById('financeLogsBody');
    if (!tbody) return;
    
    try {
        const res = await fetch(`${API_URL}/finance/logs`);
        const data = await res.json();

        tbody.innerHTML = data.map(log => {
            const typeFromDB = String(log.type || '').trim().toLowerCase();
            const isIncome = (typeFromDB === 'in');
            
            return `
                <tr>
                    <td>${new Date(log.created_at).toLocaleDateString('ar-EG')}</td>
                    <td class="fw-bold text-dark">${log.description}</td>
                    <td class="text-center">
                        <span class="badge ${isIncome ? 'bg-success' : 'bg-danger'} px-3 rounded-pill" style="min-width: 80px; font-weight: 700;">
                            ${isIncome ? 'وارد' : 'صادر'}
                        </span>
                    </td>
                    <td class="fw-bold ${isIncome ? 'text-success' : 'text-danger'}">
                        ${isIncome ? '+' : '-'}${log.amount} ₪
                    </td>
                </tr>`;
        }).join('');
    } catch (e) { 
        console.error("Finance Logs Error:", e); 
    }
}

function setupEventListeners() {
    const toggleBtn = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('mainContent');
    
    if (toggleBtn && sidebar && mainContent) {
        toggleBtn.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            mainContent.classList.toggle('expanded');
        });
    }



    document.getElementById('stdFinanceSearch')?.addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        document.querySelectorAll('#studentFinanceBody tr').forEach(row => {
            row.style.display = row.innerText.toLowerCase().includes(term) ? '' : 'none';
        });
    });
}

function openExpenseModal() {
    if (!expenseModalInstance) {
        const modalEl = document.getElementById('expenseModal');
        expenseModalInstance = new bootstrap.Modal(modalEl);
    }
    document.getElementById('expenseForm').reset();
    document.getElementById('exp_date').valueAsDate = new Date();
    expenseModalInstance.show();
}

async function saveExpense() {
    const data = {
        title: document.getElementById('exp_title').value,
        category: document.getElementById('exp_category').value,
        amount: document.getElementById('exp_amount').value,
        date: document.getElementById('exp_date').value,
        notes: document.getElementById('exp_notes').value
    };

    if (!data.title || !data.amount) {
        return Swal.fire('تنبيه', 'يرجى إدخال العنوان والمبلغ', 'warning');
    }

    try {
        const res = await fetch(`${API_URL}/finance/expenses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            Swal.fire('تم التسجيل', 'تم حفظ المصروف بنجاح', 'success').then(() => location.reload());
        }
    } catch (e) {
        Swal.fire('خطأ', 'فشل الاتصال بالسيرفر', 'error');
    }
}

const FinanceApp = {
    generateMonthlyInvoices: async () => {
        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();

        const confirmResult = await Swal.fire({
            title: `توليد مطالبات شهر ${currentMonth}-${currentYear}`,
            text: "سيتم إنشاء فواتير للطلاب ومستحقات للمدرسين تلقائياً.",
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، ابدأ التوليد'
        });

        if (!confirmResult.isConfirmed) return;

        Swal.fire({ title: 'جاري العمل...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

        try {
            const res = await fetch(`${API_URL}/finance/generate-monthly-bulk`, { 
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ month: currentMonth, year: currentYear })
            });

            if (res.ok) {
                await Swal.fire({ icon: 'success', title: 'تمت العملية' });
                location.reload();
            } else {
                throw new Error('فشل التوليد');
            }
        } catch (e) {
            Swal.fire('خطأ', e.message, 'error');
        }
    },
    exportToExcel: () => { window.print(); }
};

// تأكد أن الكائن FinanceApp موجود، أو أضف الدالة له مباشرة

FinanceApp.exportToExcel = function() {
    // 1. تحديد الجدول الذي تريد تصديره (تأكد من الـ ID للجدول عندك)
    const table = document.getElementById('teacherSettlementTable'); 
    
    if (!table) {
        alert("الجدول غير موجود!");
        return;
    }

    // 2. عمل نسخة مؤقتة من الجدول عشان "نحذف" منها عمود الأزرار (عشان يطلع الملف مرتب)
    const tempTable = table.cloneNode(true);
    const rows = tempTable.querySelectorAll('tr');
    
    rows.forEach(row => {
        if (row.cells.length > 0) {
            // حذف آخر عمود (اللي فيه زر صرف الراتب) لأنه ما بيلزم في الإكسل
            row.deleteCell(-1); 
        }
    });

    // 3. تحويل الجدول المنسق إلى ورقة عمل (Worksheet)
    const ws = XLSX.utils.table_to_sheet(tempTable);

    // 4. إنشاء ملف إكسل (Workbook) وإضافة الورقة له
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "الرواتب");

    // 5. تحديد اسم الملف مع التاريخ الحالي
    const fileName = `السجل التفصيلي${new Date().toLocaleDateString('en-GB')}.xlsx`;

    // 6. تحميل الملف تلقائياً
    XLSX.writeFile(wb, fileName);
};

async function loadCoursePerformance() {
    try {
        const response = await fetch('/api/finance/courses-performance');
        const courses = await response.json();
        
        if (!Array.isArray(courses)) return;

        const tbody = document.getElementById('coursePerformanceBody');
        tbody.innerHTML = courses.map(course => {
            const perc = course.collection_percentage || 0;
            const progressColor = perc < 50 ? 'bg-danger' : (perc < 80 ? 'bg-warning' : 'bg-success');

            // ركز هنا: استخدمنا course.ofr_id (بالشرطة السفلية) كما يأتي من السيرفر
            return `
                <tr>
                    <td>
                        <strong>${course.course_title}</strong><br>
                        <small class="text-muted">${course.course_room || 'بدون قاعة'}</small>
                    </td>
                    <td>${course.course_time || '-'}</td>
                    <td><span class="badge bg-info text-dark">${course.student_count} طالب</span></td>
                    <td>
                        <div class="d-flex align-items-center" style="min-width: 120px;">
                            <div class="progress w-100 me-2" style="height: 8px;">
                                <div class="progress-bar ${progressColor}" style="width: ${perc}%"></div>
                            </div>
                            <small>${perc}%</small>
                        </div>
                    </td>
                    <td>
                        <button class="btn btn-sm btn-outline-danger" 
                                onclick="showDebtors('${course.ofr_id}')"> 
                            <i class="fas fa-search-dollar"></i> الديون
                        </button>
                    </td>
                </tr>`;
        }).join('');
    } catch (err) {
        console.error("Error loading performance:", err);
    }
}

async function showDebtors(ofrId) {
    // 1. حماية: لو الـ ID مش موجود أو "undefined" وقف فوراً
    if (!ofrId || ofrId === 'undefined') {
        Swal.fire('خطأ', 'لم يتم العثور على معرف الدورة', 'error');
        return;
    }

    try {
        const response = await fetch(`/api/finance/course-debtors/${ofrId}`);
        
        // 2. تأكد أن الرد ناجح قبل محاولة قراءة البيانات
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'فشل جلب البيانات');
        }

        const debtors = await response.json();
        
        const list = document.getElementById('debtorsList');
        if (!debtors || debtors.length === 0) {
            list.innerHTML = '<li class="list-group-item text-center">لا يوجد ديون مستحقة</li>';
        } else {
            list.innerHTML = debtors.map(d => `
                <li class="list-group-item d-flex justify-content-between align-items-center py-3">
                    <div>
                        <div class="fw-bold text-dark" style="font-size: 1.05rem;">
                            <i class="fas fa-user-graduate me-2 text-primary"></i> ${d.std_name}
                        </div>
                        <div class="small mt-1">
                            <span class="text-muted">المطلوب: ${d.total} ₪</span> | 
                            <span class="text-success">المدفوع: ${d.paid} ₪</span>
                        </div>
                    </div>
                    <div class="text-end">
                        <span class="badge bg-danger rounded-pill p-2" style="font-size: 0.9rem;">
                            باقي: ${d.remaining} ₪
                        </span>
                    </div>
                </li>
            `).join('');
        }
        
        new bootstrap.Modal(document.getElementById('debtorsModal')).show();

    } catch (err) {
        console.error("Debtors Load Error:", err);
        Swal.fire('خطأ', 'حدثت مشكلة أثناء جلب الديون: ' + err.message, 'error');
    }
}

async function exportReportToExcel(reportType) {
    Swal.fire({ title: 'جاري تحضير الملف...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
        let endpoint = reportType === 'debts' ? '/finance/student-accounts' : '/finance/logs';
        const res = await fetch(`${API_URL}${endpoint}`);
        const data = await res.json();
        
        let reportData = [];
        let fileName = "";

        if (reportType === 'debts') {
            fileName = "تقرير_ديون_الطلاب";
            reportData = data.filter(s => (s.total_due - s.total_paid) > 0).map(s => ({
                "اسم الطالب": s.std_name,
                "الدورة": s.crs_title,
                "المبلغ الكلي": s.total_due + " ₪",
                "المدفوع": s.total_paid + " ₪",
                "المتبقي (الدين)": (s.total_due - s.total_paid) + " ₪",
                "تاريخ التسجيل": new Date(s.created_at || Date.now()).toLocaleDateString('ar-EG')
            }));
        } else {
            // فلترة السجلات (إيرادات، مصاريف، أو الكل)
            let filteredLogs = data;
            if (reportType === 'income') {
                filteredLogs = data.filter(l => String(l.type).toLowerCase() === 'in');
                fileName = "تقرير_الإيرادات_التفصيلي";
            } else if (reportType === 'expenses') {
                filteredLogs = data.filter(l => String(l.type).toLowerCase() === 'out');
                fileName = "تقرير_المصاريف_والرواتب";
            } else {
                fileName = "التقرير_المالي_العام_صافي_الأرباح";
            }

            reportData = filteredLogs.map(l => ({
                "التاريخ": new Date(l.created_at).toLocaleDateString('ar-EG'),
                "البيان": l.description,
                "النوع": String(l.type).toLowerCase() === 'in' ? 'وارد' : 'صادر',
                "المبلغ": l.amount + " ₪"
            }));
        }

        if (reportData.length === 0) {
            Swal.fire("تنبيه", "لا توجد بيانات لتصديرها لهذا القسم", "info");
            return;
        }

        // تحويل البيانات لإكسيل
        const ws = XLSX.utils.json_to_sheet(reportData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Financial Report");
        
        // تحميل الملف
        XLSX.writeFile(wb, `${fileName}_${new Date().toLocaleDateString('en-GB')}.xlsx`);
        Swal.close();

    } catch (e) {
        console.error(e);
        Swal.fire("خطأ", "فشل استخراج البيانات", "error");
    }
}


// أضف هذه الدالة فقط في نهاية الملف لربطها بالكائن الموجود مسبقاً
FinanceApp.exportToExcel = function() {
    // نحدد الجدول الذي نريد تصديره بواسطة الـ ID الصحيح
    const table = document.getElementById('financeLogsTable');
    
    if (!table) {
        Swal.fire("خطأ", "لم يتم العثور على جدول البيانات (financeLogsTable)", "error");
        return;
    }

    // تحويل الجدول إلى ورقة عمل (Worksheet)
    const ws = XLSX.utils.table_to_sheet(table);
    
    // إنشاء كتاب عمل جديد (Workbook)
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "سجل الحركات");

    // استخراج التاريخ الحالي لتسمية الملف
    const date = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
    
    // تحميل الملف
    XLSX.writeFile(wb, `سجل_الحركات_المالية_${date}.xlsx`);
    
    Swal.fire({
        icon: 'success',
        title: 'تم التصدير بنجاح',
        text: 'تم حفظ ملف سجل الحركات الموحد',
        timer: 2000,
        showConfirmButton: false
    });
};

const sidebar = document.getElementById('sidebar');
const brandLogo = document.getElementById('brandLogo');
const mainContent = document.querySelector('.main-content');

brandLogo.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
});


// تشغيل الدالة عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', loadCoursePerformance);


window.openStudentPayModal = openStudentPayModal;
window.processStudentPayment = processStudentPayment;
window.toggleBankField = toggleBankField;
window.openTeacherPayModal = openTeacherPayModal;
window.processTeacherPayment = processTeacherPayment;
window.calculateSplit = calculateSplit;
window.openExpenseModal = openExpenseModal;
window.saveExpense = saveExpense;
window.FinanceApp = FinanceApp;