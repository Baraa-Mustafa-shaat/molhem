localStorage.clear();

const form = document.getElementById('loginForm');

form.addEventListener('submit', async function(e) {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();
        
        // --- سطر التفتيش: افتح Console المتصفح وشوف شو بينطبع ---
        console.log("البيانات القادمة من السيرفر:", data);

        if (response.ok) {
            // فحص ذكي: لو البيانات موجودة في data.user أو في data مباشرة
            const userId = data.user?.usr_id || data.usr_id || data.id;
            const userName = data.user?.usr_name || data.usr_name || data.name;

            if (userId && userName) {
                localStorage.setItem('userId', userId);
                localStorage.setItem('userName', userName);
                localStorage.setItem('usr_role', data.user.usr_role);
            } else {
                console.warn("⚠️ السيرفر لم يرسل userId أو userName بشكل صحيح");
            }

            Swal.fire({
                icon: 'success',
                title: data.message,
                showConfirmButton: false,
                timer: 1500
            }).then(() => {
                if (data.redirect) {
                    localStorage.setItem('usr_role', data.user.usr_role); // خزن الرول
                    window.location.href = '/Mulhem_Education_Center/main'; // بدل ما كانت /html/Dashboard.html
                }
            });
        } else {
            Swal.fire({ icon: 'error', title: 'خطأ', text: data.message });
        }
    } catch (err) {
        console.error(err);
        Swal.fire({ icon: 'error', title: 'خطأ', text: 'فشل الاتصال بالسيرفر' });
    }
});