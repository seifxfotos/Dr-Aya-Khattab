window.initClinicChat = function () {
    const role = localStorage.getItem('clinic_user_role');
    if (role !== 'admin' && role !== 'reception') return;
    // 1. حقن مكتبة الأيقونات FontAwesome تلقائياً
    if (!document.getElementById('chat-font-awesome')) {
        const faLink = document.createElement('link');
        faLink.id = 'chat-font-awesome';
        faLink.rel = 'stylesheet';
        faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
        document.head.appendChild(faLink);
    }

    // 2. الانتظار حتى يتم تحميل الصفحة بالكامل لمنع تعليق النظام
    function domReady(cb) {
        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            cb();
        } else {
            document.addEventListener('DOMContentLoaded', cb);
        }
    }

    // 3. التحقق من وجود Firebase
    function loadFirebaseSDK(callback) {
        if (typeof window.firebase !== 'undefined' && typeof window.firebase.database !== 'undefined') {
            callback();
            return;
        }
        
        const scriptApp = document.createElement('script');
        scriptApp.src = "https://www.gstatic.com/firebasejs/10.8.1/firebase-app-compat.js";
        scriptApp.onload = function() {
            const scriptDb = document.createElement('script');
            scriptDb.src = "https://www.gstatic.com/firebasejs/10.8.1/firebase-database-compat.js";
            scriptDb.onload = callback;
            document.head.appendChild(scriptDb);
        };
        document.head.appendChild(scriptApp);
    }

    domReady(function() {
        loadFirebaseSDK(function() {
            // 4. إضافة تصميم الشات (CSS) 
            if (!document.getElementById('clinic-chat-styles')) {
                const style = document.createElement('style');
                style.id = 'clinic-chat-styles';
                style.innerHTML = `
                    .chat-toggle-btn { position: fixed; bottom: 145px; right: 25px; z-index: 99999; background: linear-gradient(135deg, var(--primary-blue, #0093D0), var(--primary-green, #8CC63F)); color: white; border: none; width: 60px; height: 60px; border-radius: 50%; cursor: pointer; box-shadow: 0 5px 20px rgba(0,0,0,0.2); font-size: 24px; display: flex; align-items: center; justify-content: center; transition: 0.3s; }
                    .chat-toggle-btn:hover { transform: scale(1.1); }
                    .chat-badge { position: absolute; top: -5px; right: -5px; background-color: #e74c3c; color: white; border-radius: 50%; width: 24px; height: 24px; font-size: 12px; font-weight: 800; display: none; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 2px 5px rgba(0,0,0,0.2); animation: pulseBadge 1.5s infinite; }
                    @keyframes pulseBadge { 0% { transform: scale(1); } 50% { transform: scale(1.15); } 100% { transform: scale(1); } }

                    .chat-box-wrapper { position: fixed; bottom: 215px; right: 25px; width: 380px; max-width: calc(100vw - 30px); height: 500px; max-height: calc(100dvh - 230px); background: var(--chat-bg, #e5ded8); border: 1px solid var(--glass-border, rgba(255,255,255,0.5)); border-radius: 20px; box-shadow: 0 15px 35px rgba(0,0,0,0.2); z-index: 99999; display: none; flex-direction: column; overflow: hidden; transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1); transform-origin: bottom right; }
                    :root[data-theme="dark"] .chat-box-wrapper { --chat-bg: #0b141a; }
                    .chat-box-wrapper.fullscreen { bottom: 0 !important; right: 0 !important; width: 100vw !important; height: 100dvh !important; max-width: 100vw !important; max-height: 100dvh !important; border-radius: 0; z-index: 999999; }
                    .chat-box-wrapper.fullscreen .chat-messages { padding: 30px 10vw; }
                    .chat-box-wrapper.fullscreen .msg-text-content { font-size: 17px; }
                    .chat-box-wrapper.fullscreen .message-content { padding: 12px 18px; }
                    
                    .chat-header { background: var(--primary-blue, #0093D0); color: white; padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; font-weight: 700; box-shadow: 0 2px 5px rgba(0,0,0,0.1); z-index: 10; flex-shrink: 0; }
                    .header-controls { display: flex; align-items: center; gap: 8px; }
                    .chat-header select { background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.5); color: white; padding: 4px 10px; border-radius: 8px; font-family: 'Cairo'; font-size: 13px; font-weight: 600; outline: none; cursor: pointer; transition: 0.3s; }
                    .chat-header select option { background: var(--card-bg, #fff); color: var(--text-dark, #333); }
                    .icon-btn { background: rgba(255,255,255,0.15); border: none; color: white; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: flex; justify-content: center; align-items: center; transition: 0.3s; }
                    .icon-btn:hover { background: rgba(255,255,255,0.3); transform: scale(1.05); }

                    .chat-messages { flex: 1; min-height: 0; padding: 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 5px; scroll-behavior: smooth;}
                    .message-row { display: flex; flex-direction: column; margin-bottom: 15px; width: 100%; position: relative; }
                    .message-row.doctor { align-items: flex-start; } 
                    .message-row.reception { align-items: flex-end; } 
                    .msg-flex { display: flex; align-items: center; gap: 8px; max-width: 85%; }
                    .msg-flex.reception { flex-direction: row-reverse; } 

                    .message-content { padding: 8px 14px; border-radius: 12px; position: relative; box-shadow: 0 1px 3px rgba(0,0,0,0.15); }
                    .message-content::before { content: ""; position: absolute; top: 0; border: 10px solid transparent; }
                    .message-content.doctor { background: var(--primary-blue, #0093D0); color: white; border-top-right-radius: 0; }
                    .message-content.doctor::before { right: -10px; border-top-color: var(--primary-blue, #0093D0); border-left-color: var(--primary-blue, #0093D0); }
                    .message-content.reception { background: var(--primary-green, #8CC63F); color: white; border-top-left-radius: 0; }
                    .message-content.reception::before { left: -10px; border-top-color: var(--primary-green, #8CC63F); border-right-color: var(--primary-green, #8CC63F); }

                    .sender-name { font-size: 11px; font-weight: 800; margin-bottom: 2px; opacity: 0.9; }
                    .msg-text-content { font-size: 14.5px; line-height: 1.5; word-break: break-word; }
                    .msg-edited-tag { font-size: 10px; opacity: 0.7; font-style: italic; margin-right: 6px; }

                    .msg-actions { display: flex; gap: 5px; opacity: 0; visibility: hidden; transition: 0.2s ease; }
                    .msg-flex:hover .msg-actions { opacity: 1; visibility: visible; }
                    .msg-actions button { background: var(--card-bg, #fff); color: var(--text-dark, #333); border: 1px solid var(--glass-border, #ccc); width: 28px; height: 28px; border-radius: 50%; cursor: pointer; display: flex; justify-content: center; align-items: center; font-size: 11px; box-shadow: 0 2px 5px rgba(0,0,0,0.1); transition: 0.2s; }
                    .msg-actions button:hover { background: var(--primary-blue, #0093D0); color: white; transform: scale(1.1); border-color: transparent;}
                    .msg-actions button.delete-btn:hover { background: #e74c3c; color: white; }

                    .message-meta { display: flex; align-items: center; gap: 4px; font-size: 11px; margin-top: 4px; opacity: 0.6; padding: 0 5px; color: var(--text-dark, #333); font-weight: 600;}
                    .msg-status i { font-size: 13px; }
                    .msg-status i.fa-check-double { color: #3498db; opacity: 1; text-shadow: 0 0 1px rgba(0,0,0,0.1); }
                    .msg-status i.fa-check { opacity: 0.8; }

                    .chat-input-area { padding: 12px 15px; background: var(--card-bg, #fff); display: flex; gap: 10px; border-top: 1px solid var(--glass-border, #ccc); align-items: center; position: relative; z-index: 10; flex-shrink: 0; }
                    .chat-input-area input { flex: 1; padding: 12px 20px; border: 1px solid var(--glass-border, #ccc); border-radius: 25px; font-family: 'Cairo'; font-size: 14.5px; outline: none; background: var(--bg-color, #f4f7f6); color: var(--text-dark, #333); box-shadow: inset 0 2px 5px rgba(0,0,0,0.02); transition: 0.3s; }
                    .chat-input-area input:focus { border-color: var(--primary-blue, #0093D0); box-shadow: 0 0 8px rgba(0, 147, 208, 0.2); }
                    .send-btn { background: linear-gradient(135deg, var(--primary-blue, #0093D0), var(--primary-green, #8CC63F)); color: white; border: none; width: 45px; height: 45px; border-radius: 50%; cursor: pointer; display: flex; justify-content: center; align-items: center; font-size: 16px; transition: 0.3s; box-shadow: 0 4px 10px rgba(0,0,0,0.15); flex-shrink: 0; }
                    .send-btn:hover { transform: scale(1.08) rotate(-10deg); }
                    .send-btn.edit-mode { background: #f39c12; transform: none; }
                    .cancel-edit-btn { position: absolute; top: -35px; right: 15px; background: #e74c3c; color: white; border: none; border-radius: 12px; padding: 5px 12px; font-family: 'Cairo'; font-size: 12px; font-weight: 700; cursor: pointer; display: none; box-shadow: 0 2px 5px rgba(0,0,0,0.2); transition: 0.2s; }
                    .cancel-edit-btn:hover { transform: translateY(-2px); }

                    /* ضبط الشات على شاشات الموبايل بالطول */
                    @media (max-width: 600px) and (orientation: portrait) {
                        .chat-toggle-btn { bottom: 85px; right: 16px; width: 52px; height: 52px; font-size: 21px; }
                        .chat-box-wrapper { bottom: 145px; right: 12px; left: 12px; width: auto; max-width: none; height: 420px; max-height: calc(100dvh - 165px); }
                    }

                    /* ضبط الشات تلقائياً عند قلب الموبايل أو التابلت بالعرض (Landscape) */
                    @media (orientation: landscape) and (max-height: 600px) {
                        .chat-toggle-btn {
                            bottom: 16px;
                            right: 16px;
                            width: 48px;
                            height: 48px;
                            font-size: 20px;
                        }
                        .chat-box-wrapper {
                            bottom: 72px;
                            right: 16px;
                            width: 460px;
                            max-width: calc(100vw - 32px);
                            height: calc(100dvh - 84px);
                            max-height: calc(100dvh - 84px);
                            border-radius: 14px;
                        }
                        .chat-header {
                            padding: 7px 14px;
                            font-size: 13.5px;
                        }
                        .chat-header select {
                            padding: 2px 8px;
                            font-size: 12px;
                        }
                        .icon-btn {
                            width: 28px;
                            height: 28px;
                        }
                        .chat-messages {
                            padding: 10px 14px;
                        }
                        .message-row {
                            margin-bottom: 8px;
                        }
                        .chat-input-area {
                            padding: 7px 10px;
                            gap: 8px;
                        }
                        .chat-input-area input {
                            padding: 8px 14px;
                            font-size: 13.5px;
                        }
                        .send-btn {
                            width: 38px;
                            height: 38px;
                            font-size: 14px;
                        }
                    }
                `;
                document.head.appendChild(style);
            }

            // 5. إضافة هيكل الشات (HTML) 
            if (!document.getElementById('chatBox')) {
                const chatHTML = `
                    <button class="chat-toggle-btn" onclick="toggleChat()" title="محادثة عيادة د.آية">
                        <i class="fa-solid fa-comments"></i>
                        <span class="chat-badge" id="chatBadge">0</span>
                    </button>

                    <div class="chat-box-wrapper" id="chatBox">
                        <div class="chat-header">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <i class="fa-solid fa-clinic-medical" style="font-size: 18px;"></i>
                                <span>محادثة العيادة</span>
                            </div>
                            <div class="header-controls">
                                <select id="userRole" onchange="changeUserRole()">
                                    <option value="reception">الريسبشن</option>
                                    <option value="doctor">د. آية خطاب</option>
                                </select>
                                <button class="icon-btn" onclick="toggleFullScreen()" title="تكبير/تصغير الشات">
                                    <i id="fullscreenIcon" class="fa-solid fa-expand"></i>
                                </button>
                                <button class="icon-btn" onclick="toggleChat()" title="إغلاق الشات">
                                    <i class="fa-solid fa-xmark"></i>
                                </button>
                            </div>
                        </div>
                        <div class="chat-messages" id="chatMessages">
                            <div style="text-align:center; opacity:0.5; margin-top:80px; font-weight: bold;">جاري الاتصال بالسيرفر...</div>
                        </div>
                        <div class="chat-input-area">
                            <button class="cancel-edit-btn" id="cancelEditBtn" onclick="cancelEdit()"><i class="fa-solid fa-xmark"></i> إلغاء التعديل</button>
                            <input type="text" id="chatInput" placeholder="اكتب رسالتك هنا..." onkeypress="handleKeyPress(event)">
                            <button class="send-btn" id="sendBtn" onclick="sendMessage()" title="إرسال"><i class="fa-solid fa-paper-plane"></i></button>
                        </div>
                    </div>
                `;
                const div = document.createElement('div');
                div.innerHTML = chatHTML;
                document.body.appendChild(div);
            }

            // 6. استعادة قاعدة البيانات القديمة للشات لاسترجاع التاريخ
            const chatFirebaseConfig = {
                apiKey: "AIzaSyBqKz2ZljT1UYoLArN3bBjvVbODTWAkIy0",
                authDomain: "clinic-system-fe2e4.firebaseapp.com",
                databaseURL: "https://clinic-system-fe2e4-default-rtdb.firebaseio.com",
                projectId: "clinic-system-fe2e4",
            };

            let chatApp;
            try {
                chatApp = firebase.app('ClinicChatApp');
            } catch (e) {
                chatApp = firebase.initializeApp(chatFirebaseConfig, 'ClinicChatApp');
            }
            
            const database = chatApp.database();
            const chatRef = database.ref('clinic_chat');

            window.playNotificationSound = function() {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const oscillator = audioCtx.createOscillator();
                    const gainNode = audioCtx.createGain();
                    oscillator.type = 'sine';
                    oscillator.frequency.setValueAtTime(587.33, audioCtx.currentTime); 
                    oscillator.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.1);
                    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
                    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
                    oscillator.connect(gainNode);
                    gainNode.connect(audioCtx.destination);
                    oscillator.start();
                    oscillator.stop(audioCtx.currentTime + 0.3);
                } catch (e) { }
            };

            window.chatMessagesData = window.chatMessagesData || [];
            window.editingMsgId = window.editingMsgId || null;
            let isWindowFocused = document.hasFocus();
            let initialLoadDone = false;

            window.addEventListener('focus', () => { isWindowFocused = true; checkAndMarkSeen(); });
            window.addEventListener('blur', () => { isWindowFocused = false; });

            window.toggleFullScreen = function() {
                const chatBox = document.getElementById('chatBox');
                const icon = document.getElementById('fullscreenIcon');
                if(!chatBox) return;
                chatBox.classList.toggle('fullscreen');
                if (chatBox.classList.contains('fullscreen')) {
                    icon.classList.replace('fa-expand', 'fa-compress');
                } else {
                    icon.classList.replace('fa-compress', 'fa-expand');
                }
                setTimeout(scrollToBottom, 300);
            };

            window.toggleChat = function() {
                const box = document.getElementById('chatBox');
                if(!box) return;
                const isHidden = box.style.display !== 'flex';
                box.style.display = isHidden ? 'flex' : 'none';
                if(isHidden) {
                    const badge = document.getElementById('chatBadge');
                    if(badge) badge.style.display = 'none';
                    scrollToBottom();
                    checkAndMarkSeen();
                }
            };

            window.changeUserRole = function() {
                const roleElem = document.getElementById('userRole');
                if(roleElem) {
                    localStorage.setItem('chat_current_role', roleElem.value);
                    renderMessages(window.chatMessagesData);
                }
            };

            if (!window.chatListenerActive) {
                window.chatListenerActive = true;
                let savedRole = localStorage.getItem('chat_current_role') || 'reception';
                const roleSelect = document.getElementById('userRole');
                if(roleSelect) roleSelect.value = savedRole;

                chatRef.on('value', (snapshot) => {
                    const data = snapshot.val() || {}; 
                    let newMessages = [];
                    for (let key in data) { newMessages.push({ id: key, ...data[key] }); }

                    if (initialLoadDone && newMessages.length > window.chatMessagesData.length) {
                        let lastMsg = newMessages[newMessages.length - 1];
                        let currentRole = roleSelect ? roleSelect.value : 'reception';
                        if (lastMsg && lastMsg.role !== currentRole) {
                            if (typeof window.playNotificationSound === 'function') window.playNotificationSound();
                        }
                    }

                    window.chatMessagesData = newMessages;
                    initialLoadDone = true;
                    renderMessages(window.chatMessagesData);
                    checkAndMarkSeen();
                }, (error) => {
                    console.error("Chat Firebase Error:", error);
                    const msgContainer = document.getElementById('chatMessages');
                    if (msgContainer) {
                        msgContainer.innerHTML = '<div style="text-align:center; color:var(--danger); margin-top:80px; font-weight: bold;">تعذر الاتصال بالسيرفر! يرجى التأكد من صلاحيات الفايربيز.</div>';
                    }
                });
            }

            function checkAndMarkSeen() {
                const chatBox = document.getElementById('chatBox');
                const roleSelect = document.getElementById('userRole');
                if (!chatBox || !roleSelect) return;
                
                const isBoxOpen = chatBox.style.display === 'flex';
                const currentRole = roleSelect.value || 'reception';
                
                if (isBoxOpen && isWindowFocused && window.chatMessagesData.length > 0) {
                    let updates = {};
                    let hasUpdates = false;
                    window.chatMessagesData.forEach(msg => {
                        if (msg.role !== currentRole && msg.status !== 'seen') {
                            updates[`${msg.id}/status`] = 'seen';
                            hasUpdates = true;
                        }
                    });
                    if (hasUpdates) chatRef.update(updates);
                }
            }

            function renderMessages(messages) {
                const container = document.getElementById('chatMessages');
                const roleSelect = document.getElementById('userRole');
                const chatBox = document.getElementById('chatBox');
                if(!container) return;
                
                let isAtBottom = container.scrollHeight - container.scrollTop <= container.clientHeight + 80;
                const currentRole = roleSelect ? roleSelect.value : 'reception';
                const isBoxOpen = chatBox ? chatBox.style.display === 'flex' : false;

                container.innerHTML = '';
                if(messages.length === 0) {
                    container.innerHTML = '<div style="text-align:center; opacity:0.5; margin-top:80px; font-weight:bold;">رسايل العيادة هتبدأ هنا.. صباح الخير! <i class="fa-solid fa-mug-hot"></i></div>';
                    return;
                }

                messages.forEach(msg => {
                    let isMe = msg.role === currentRole;
                    let senderTitle = msg.role === 'doctor' ? 'د. آية خطاب' : 'الريسبشن';
                    let statusIcon = isMe ? (msg.status === 'seen' ? '<i class="fa-solid fa-check-double"></i>' : '<i class="fa-solid fa-check"></i>') : '';
                    let statusClass = msg.status === 'seen' ? 'seen' : '';
                    
                    let safeText = escapeHtml(msg.text || '');
                    let jsSafeText = safeText.replace(/'/g, "\\'");
                    
                    let actionsHtml = isMe ? `<div class="msg-actions"><button onclick="startEdit('${msg.id}', '${jsSafeText}')" title="تعديل"><i class="fa-solid fa-pen"></i></button><button class="delete-btn" onclick="deleteMessage('${msg.id}')" title="حذف"><i class="fa-solid fa-trash"></i></button></div>` : '';
                    let editedTag = msg.edited ? '<span class="msg-edited-tag">(معدلة)</span>' : '';

                    let div = document.createElement('div');
                    div.className = `message-row ${msg.role}`;
                    div.innerHTML = `
                        <div class="msg-flex ${msg.role}">
                            <div class="message-content ${msg.role}">
                                <div class="sender-name">${senderTitle}</div>
                                <div class="msg-text-content">${safeText}</div> ${editedTag}
                            </div>
                            ${actionsHtml}
                        </div>
                        <div class="message-meta">
                            <span class="msg-time">${msg.time || ''}</span>
                            <span class="msg-status ${statusClass}">${statusIcon}</span>
                        </div>
                    `;
                    container.appendChild(div);
                });

                const badge = document.getElementById('chatBadge');
                if (badge) {
                    if (isBoxOpen) {
                        badge.style.display = 'none';
                    } else {
                        let unreadCount = messages.filter(msg => msg.role !== currentRole && msg.status !== 'seen').length;
                        if (unreadCount > 0) {
                            badge.innerText = unreadCount > 9 ? '9+' : unreadCount;
                            badge.style.display = 'flex';
                        } else {
                            badge.style.display = 'none';
                        }
                    }
                }

                if (isAtBottom) scrollToBottom();
            }

            function escapeHtml(text) {
                if (typeof text !== 'string') return text;
                return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
            }

            window.sendMessage = function() {
                const input = document.getElementById('chatInput');
                if(!input) return;
                const text = input.value.trim();
                if(!text) return;
                const roleSelect = document.getElementById('userRole');
                const role = roleSelect ? roleSelect.value : 'reception';
                const timeStr = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
                input.value = '';

                if (window.editingMsgId) {
                    chatRef.child(window.editingMsgId).update({ text: text, edited: true });
                    window.cancelEdit(); 
                } else {
                    const newMsgRef = chatRef.push();
                    newMsgRef.set({ role: role, time: timeStr, text: text, status: 'sent', edited: false, timestamp: firebase.database.ServerValue.TIMESTAMP });
                }
                scrollToBottom();
            };

            window.startEdit = function(id, oldText) {
                window.editingMsgId = id;
                const input = document.getElementById('chatInput');
                if(!input) return;
                input.value = oldText; input.focus();
                const sendBtn = document.getElementById('sendBtn');
                if(sendBtn) {
                    sendBtn.innerHTML = '<i class="fa-solid fa-check"></i>'; 
                    sendBtn.classList.add('edit-mode');
                }
                const cancelBtn = document.getElementById('cancelEditBtn');
                if(cancelBtn) cancelBtn.style.display = 'block';
            };

            window.cancelEditor = function() {
                window.editingMsgId = null; 
                const input = document.getElementById('chatInput');
                if(input) input.value = '';
                const sendBtn = document.getElementById('sendBtn');
                if(sendBtn) {
                    sendBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i>'; 
                    sendBtn.classList.remove('edit-mode');
                }
                const cancelBtn = document.getElementById('cancelEditBtn');
                if(cancelBtn) cancelBtn.style.display = 'none';
            };
            window.cancelEdit = window.cancelEditor;

            window.deleteMessage = function(id) { if (confirm('هل أنت متأكد من مسح هذه الرسالة للطرفين؟')) chatRef.child(id).remove(); };
            window.handleKeyPress = function(e) { if (e.key === 'Enter') window.sendMessage(); };
            window.scrollToBottom = function() { 
                const container = document.getElementById('chatMessages'); 
                if(container) container.scrollTop = container.scrollHeight; 
            };
        });
    });
};
window.initClinicChat();
