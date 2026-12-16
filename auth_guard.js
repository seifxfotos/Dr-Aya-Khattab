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

    if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    }

    if (!document.getElementById('clinic-audit-logger-script')) {
        const s = document.createElement('script');
        s.id = 'clinic-audit-logger-script';
        s.src = 'audit_logger.js';
        document.head.appendChild(s);
    }

    const path = window.location.pathname.toLowerCase();
    const isLoginGate = path.endsWith('/') || path.includes('all');
    const isCardsPage = path.includes('cards');
    const isSalaryPage = path.includes('salary');
    const isFoodMapPage = path.includes('food_map');
    const isCallCenterPage = path.includes('call_center') || path.includes('callcenter');
    const isMedRepPage = path.includes('medical_rep') || path.includes('medrep');

    if (!isLoginGate) {
        document.documentElement.style.visibility = 'hidden';
    }

    function redirectTo(target) {
        window.location.replace(target);
    }

    let sessionVersionListenerAttached = false;

    function attachRealtimeSessionWatcher(db) {
        if (sessionVersionListenerAttached) return;
        sessionVersionListenerAttached = true;

        db.ref('system_auth/session_version').on('value', async (snap) => {
            const serverVer = parseInt(snap.val() || '1', 10);
            const storedRaw = localStorage.getItem('clinic_session_v');

            if (!storedRaw) {
                localStorage.setItem('clinic_session_v', String(serverVer));
                return;
            }

            const localVer = parseInt(storedRaw, 10);
            if (localVer > 0 && localVer !== serverVer) {
                localStorage.removeItem('clinic_session_v');
                localStorage.removeItem('clinic_user_role');
                await firebase.auth().signOut();
                if (!isLoginGate) {
                    redirectTo('all.html');
                } else {
                    window.location.reload();
                }
            }
        });
    }

    firebase.auth().onAuthStateChanged(async (user) => {
        if (!user) {
            localStorage.removeItem('clinic_user_role');
            document.querySelectorAll('.chat-toggle-btn, .chat-box-wrapper').forEach(el => el.remove());
            if (!isLoginGate) {
                redirectTo('all.html');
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

            const serverVer = parseInt(verSnap.val() || '1', 10);
            const storedRaw = localStorage.getItem('clinic_session_v');

            if (!storedRaw) {
                localStorage.setItem('clinic_session_v', String(serverVer));
            } else {
                const localVer = parseInt(storedRaw, 10);
                if (localVer > 0 && localVer !== serverVer) {
                    localStorage.removeItem('clinic_session_v');
                    await firebase.auth().signOut();
                    redirectTo('all.html');
                    return;
                }
            }

            attachRealtimeSessionWatcher(db);

            const userData = userSnap.val();
            if (!userData || !userData.role) {
                await firebase.auth().signOut();
                redirectTo('all.html');
                return;
            }

            let role = userData.role;
            if (role === 'call_center') role = 'callcenter';
            if (role === 'medrep' || role === 'med_rep') role = 'medical_rep';

            localStorage.setItem('clinic_user_role', role);
            localStorage.setItem('clinic_user_name', userData.name || '');
            localStorage.setItem('chat_current_role', role === 'admin' ? 'doctor' : 'reception');

            if (isCallCenterPage || role === 'callcenter' || isMedRepPage || role === 'medical_rep') {
                document.querySelectorAll('.chat-toggle-btn, .chat-box-wrapper').forEach(el => el.remove());
            } else if ((role === 'admin' || role === 'reception') && typeof window.initClinicChat === 'function') {
                window.initClinicChat();
            }

            // منع أي شخص غير الإدارة والكول سنتر من فتح صفحة الكول سنتر
            if (isCallCenterPage && role !== 'admin' && role !== 'callcenter') {
                redirectTo('all.html');
                return;
            }

            // منع أي شخص غير الإدارة والميديكال ريب من فتح صفحة الميديكال ريب
            if (isMedRepPage && role !== 'admin' && role !== 'medical_rep') {
                redirectTo('all.html');
                return;
            }

            if (role === 'doctor') {
                document.querySelectorAll('.chat-toggle-btn, .chat-box-wrapper').forEach(el => el.remove());
                if (!isCardsPage && !isLoginGate) {
                    redirectTo('cards.html');
                    return;
                }
            }

            if (role === 'reception') {
                if (isSalaryPage || isFoodMapPage || isCallCenterPage || isMedRepPage) {
                    redirectTo('all.html');
                    return;
                }
            }

            if (role === 'callcenter') {
                if (!isCallCenterPage && !isLoginGate) {
                    redirectTo('call_center.html');
                    return;
                }
            }

            if (role === 'medical_rep') {
                if (!isMedRepPage && !isLoginGate) {
                    redirectTo('medical_rep.html');
                    return;
                }
            }

            document.documentElement.style.visibility = 'visible';
            if (typeof window.onClinicAuthReady === 'function') {
                window.onClinicAuthReady(user, userData);
            }

        } catch (err) {
            console.error("Auth Guard Error:", err);
            document.documentElement.style.visibility = 'visible';
        }
    });

    window.clinicLogout = async function () {
        localStorage.removeItem('clinic_session_v');
        localStorage.removeItem('clinic_user_role');
        await firebase.auth().signOut();
        redirectTo('all.html');
    };

    window.restartAllDevices = async function () {
        if (!confirm('هل أنت متأكد من تسجيل الخروج من جميع الأجهزة المفتوحة حالياً؟')) return;
        const db = firebase.database();
        const snap = await db.ref('system_auth/session_version').once('value');
        const nextVer = (parseInt(snap.val() || '1', 10)) + 1;
        await db.ref('system_auth/session_version').set(nextVer);
        localStorage.removeItem('clinic_session_v');
        localStorage.removeItem('clinic_user_role');
        await firebase.auth().signOut();
        redirectTo('all.html');
    };

    // =========================================================
    // حل الطباعة داخل Web2APK / Android WebView تلقائياً
    // =========================================================
    const isAndroidWebView = /wv|Android.*Version\/\d+\.\d+/i.test(navigator.userAgent);
    if (isAndroidWebView) {
        const nativePrint = window.print.bind(window);

        function loadHtml2Canvas() {
            return new Promise((resolve, reject) => {
                if (typeof window.html2canvas === 'function') return resolve(window.html2canvas);
                const s = document.createElement('script');
                s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
                s.onload = () => resolve(window.html2canvas);
                s.onerror = reject;
                document.head.appendChild(s);
            });
        }

        window.print = async function () {
            try {
                const h2c = await loadHtml2Canvas();
                const target = document.getElementById('resultPanel') || document.body;
                const isDiet = target.id === 'resultPanel';

                let captureEl = target;
                let wrap = null;

                if (isDiet) {
                    wrap = document.createElement('div');
                    Object.assign(wrap.style, { position: 'fixed', left: '-9999px', top: '0', zIndex: '-1' });
                    wrap.dir = document.documentElement.dir || 'rtl';
                    captureEl = target.cloneNode(true);
                    captureEl.classList.add('whatsapp-capture-card');
                    captureEl.style.display = 'block';
                    wrap.appendChild(captureEl);
                    document.body.appendChild(wrap);
                }

                const canvas = await h2c(captureEl, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
                if (wrap) document.body.removeChild(wrap);

                const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
                const file = new File([blob], 'Print-Document.png', { type: 'image/png' });

                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file], title: document.title || 'طباعة' });
                } else {
                    const dataUrl = canvas.toDataURL('image/png');
                    const a = document.createElement('a');
                    a.href = dataUrl;
                    a.download = 'Print-Document.png';
                    a.click();
                }
            } catch (err) {
                console.error('WebView Print Fallback Error:', err);
                nativePrint();
            }
        };
    }
})();
