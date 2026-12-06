// auth_guard.js - نظام الحماية والصلاحيات المركزي لعيادة د. آية خطاب
(function () {
    const firebaseConfig = {
        apiKey: "AIzaSyB5pEukP78Y_bOPcTiPwvOej0zaGePwTeI",
        authDomain: "today-2d146.firebaseapp.com",
        databaseURL: "https://today-2d146-default-rtdb.firebaseio.com",
        projectId: "today-2d146",
        storageBucket: "today-2d146.firebasestorage.app",
        messagingSenderId: "742225764525",
        appId: "1:742225764525:web:c2d49bdb5357d441a86624"
    };

    if (typeof firebase !== 'undefined' && !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }

    const path = window.location.pathname.toLowerCase();
    const isLoginGate = path.includes('all');
    const isCardsPage = path.includes('cards');
    const isSalaryPage = path.includes('salary');

    // إخفاء الصفحة مؤقتاً لحين التأكد من الصلاحية (في غير صفحة الدخول)
    if (!isLoginGate) {
        document.documentElement.style.visibility = 'hidden';
    }

    function redirectTo(target) {
        window.location.replace(target);
    }

    firebase.auth().onAuthStateChanged(async (user) => {
        if (!user) {
            if (!isLoginGate) {
                redirectTo('all_3.html');
            } else {
                document.documentElement.style.visibility = 'visible';
                if (typeof window.onClinicAuthReady === 'function') {
                    window.onClinicAuthReady(null, null);
                }
            }
            return;
        }

        try {
            const db = firebase.database();
            const [verSnap, userSnap] = await Promise.all([
                db.ref('system_auth/session_version').once('value'),
                db.ref('system_auth/roles/' + user.uid).once('value')
            ]);

            const serverVer = verSnap.val() || 1;
            const localVer = parseInt(localStorage.getItem('clinic_session_v') || '0', 10);

            // طرد فوري لأي جهاز قديم أو عند عمل ريستارت لكل الأجهزة
            if (localVer !== serverVer) {
                localStorage.setItem('clinic_session_v', String(serverVer));
                await firebase.auth().signOut();
                redirectTo('all_3.html');
                return;
            }

            const userData = userSnap.val();
            if (!userData || !userData.role) {
                await firebase.auth().signOut();
                redirectTo('all_3.html');
                return;
            }

            const role = userData.role; // admin | reception | doctor
            localStorage.setItem('clinic_user_role', role);
            localStorage.setItem('clinic_user_name', userData.name || '');
            localStorage.setItem('chat_current_role', role === 'doctor' ? 'doctor' : 'reception');

            // 1. صلاحية الطبيبات (د. منال / د. ياسمين): صفحة الكروت فقط
            if (role === 'doctor') {
                if (!isCardsPage) {
                    redirectTo('cards_4.html');
                    return;
                }
            }

            // 2. صلاحية الريسبشن (شروق): ممنوع صفحة المرتبات
            if (role === 'reception') {
                if (isSalaryPage) {
                    redirectTo('all_3.html');
                    return;
                }
            }

            // إظهار الصفحة بأمان بعد اجتياز الفحص
            document.documentElement.style.visibility = 'visible';
            if (typeof window.onClinicAuthReady === 'function') {
                window.onClinicAuthReady(user, userData);
            }

        } catch (err) {
            console.error("Auth Guard Error:", err);
            document.documentElement.style.visibility = 'visible';
        }
    });

    // دالة تسجيل الخروج من الجهاز الحالي
    window.clinicLogout = async function () {
        await firebase.auth().signOut();
        redirectTo('all_3.html');
    };

    // دالة ريستارت لكل الأجهزة (تعمل للأدمن فقط)
    window.restartAllDevices = async function () {
        if (!confirm('هل أنت متأكد من تسجيل الخروج من جميع الأجهزة المفتوحة حالياً؟')) return;
        const db = firebase.database();
        const snap = await db.ref('system_auth/session_version').once('value');
        const nextVer = (snap.val() || 1) + 1;
        await db.ref('system_auth/session_version').set(nextVer);
        localStorage.setItem('clinic_session_v', String(nextVer));
        await firebase.auth().signOut();
        redirectTo('all_3.html');
    };
})();
