(function () {
    const HIDDEN_DEVICES_KEY = 'hidden_offline_devices_v1';
    const SNAPSHOT_STORAGE_KEY = 'clinic_last_device_snapshot_v1';

    let latestLiveRaw = null;
    let cachedSnapMap = {};
    let isInitialized = false;
    let refreshTimer = null;
    let containerId = 'deviceTelemetryBar';
    let onConfirmCallback = null;

    try {
        cachedSnapMap = JSON.parse(localStorage.getItem(SNAPSHOT_STORAGE_KEY) || '{}') || {};
    } catch {
        cachedSnapMap = {};
    }

    function escapeHtml(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function getHiddenDevices() {
        try {
            return JSON.parse(localStorage.getItem(HIDDEN_DEVICES_KEY) || '[]');
        } catch {
            return [];
        }
    }

    function saveHiddenDevices(list) {
        localStorage.setItem(HIDDEN_DEVICES_KEY, JSON.stringify([...new Set(list)]));
    }

    function normalizeCoords(rawLat, rawLng) {
        const lat = parseFloat(rawLat);
        const lng = parseFloat(rawLng);
        if (isNaN(lat) || isNaN(lng)) return [null, null];
        if (lat > 31.8 && lng < 31.8) return [lng, lat];
        return [lat, lng];
    }

    function extractDeviceCoords(data) {
        if (!data) return [null, null];
        const [nLat, nLng] = normalizeCoords(data.lat ?? data.latitude, data.lng ?? data.lon ?? data.longitude);
        if (nLat && nLng) return [nLat, nLng];
        if (data.mapsUrl) {
            const match = String(data.mapsUrl).match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
            if (match) return normalizeCoords(match[1], match[2]);
        }
        return [null, null];
    }

    function normalizeDevicesMap(raw) {
        if (!raw || typeof raw !== 'object') return {};
        if ('online' in raw || 'batteryLevel' in raw || 'lastSeenMs' in raw || 'deviceModel' in raw) {
            return { primary: { id: 'primary', label: 'الهاتف 1', ...raw } };
        }
        const source = (raw.devices && typeof raw.devices === 'object') ? raw.devices : raw;
        const result = {};
        Object.entries(source).forEach(([id, val], idx) => {
            if (val && typeof val === 'object') {
                result[id] = {
                    id,
                    label: val.label || val.deviceName || `الهاتف ${idx + 1}`,
                    ...val
                };
            }
        });
        return result;
    }

    function isValidNumber(v) {
        if (v === null || v === undefined || v === '') return false;
        const n = Number(v);
        return !isNaN(n) && n >= 0;
    }

    function isValidNetwork(v) {
        if (!v) return false;
        const s = String(v).trim().toLowerCase();
        return s !== '' && s !== '--' && s !== 'none' && s !== 'null' && s !== 'undefined';
    }

    function updateSnapshotCache(rawData, db) {
        if (!rawData) return;
        const devices = normalizeDevicesMap(rawData);
        let updated = false;

        Object.entries(devices).forEach(([id, data]) => {
            const snap = { ...(cachedSnapMap[id] || {}), id, label: data.label };

            if (isValidNumber(data.batteryLevel)) {
                snap.batteryLevel = Number(data.batteryLevel);
                snap.isCharging = Boolean(data.isCharging);
                updated = true;
            }
            if (isValidNetwork(data.networkType)) {
                snap.networkType = data.networkType;
                updated = true;
            }
            if (data.signalLevel !== undefined && data.signalLevel !== null && data.signalLevel !== '') {
                snap.signalLevel = data.signalLevel;
                updated = true;
            } else if (data.signalStrength !== undefined && data.signalStrength !== null && data.signalStrength !== '') {
                snap.signalLevel = data.signalStrength;
                updated = true;
            }
            if (data.speedKmh !== undefined && data.speedKmh !== null && !isNaN(Number(data.speedKmh))) {
                snap.speedKmh = Number(data.speedKmh);
                updated = true;
            } else if (data.speed !== undefined && data.speed !== null && !isNaN(Number(data.speed))) {
                snap.speedKmh = Number(data.speed);
                updated = true;
            }
            if (typeof data.screenOn === 'boolean') {
                snap.screenOn = data.screenOn;
                updated = true;
            }
            if (typeof data.inCall === 'boolean') {
                snap.inCall = data.inCall;
                updated = true;
            }
            if (data.deviceModel && data.deviceModel !== '--') {
                snap.deviceModel = data.deviceModel;
                updated = true;
            }
            const [cLat, cLng] = extractDeviceCoords(data);
            if (cLat && cLng) {
                snap.lat = cLat;
                snap.lng = cLng;
                snap.mapsUrl = data.mapsUrl || `https://maps.google.com/?q=${cLat},${cLng}`;
                updated = true;
            }
            const lastMs = Number(data.lastSeenMs) || 0;
            if (lastMs > 0) {
                snap.lastSeenMs = lastMs;
                updated = true;
            }

            cachedSnapMap[id] = snap;
        });

        if (updated) {
            localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(cachedSnapMap));
            if (db && window.currentUserProfile && window.currentUserProfile.isAdmin) {
                db.ref('device_last_known_snapshot').update(cachedSnapMap).catch(() => {});
            }
        }
    }

    function render() {
        const container = document.getElementById(containerId);
        if (!container) return;

        const liveMap = normalizeDevicesMap(latestLiveRaw);
        const snapMap = normalizeDevicesMap(cachedSnapMap);
        const allIds = Array.from(new Set([...Object.keys(liveMap), ...Object.keys(snapMap)]));

        let hiddenDevices = getHiddenDevices();
        let hiddenChanged = false;

        const visibleIds = allIds.filter(id => {
            const liveData = liveMap[id] || null;
            const snap = snapMap[id] || null;
            const lastMs = Number(liveData?.lastSeenMs || snap?.lastSeenMs) || 0;
            const isOnline = Boolean(liveData?.online) && ((Date.now() - lastMs) <= 90000);

            if (isOnline && hiddenDevices.includes(id)) {
                hiddenDevices = hiddenDevices.filter(hid => hid !== id);
                hiddenChanged = true;
            }
            if (!isOnline && hiddenDevices.includes(id)) {
                return false;
            }
            return true;
        });

        if (hiddenChanged) saveHiddenDevices(hiddenDevices);

        if (visibleIds.length === 0) {
            container.innerHTML = `
                <div class="device-telemetry-card">
                    <div class="device-card-header">
                        <span class="device-card-title"><i class="fa-solid fa-mobile-screen-button"></i> الأجهزة</span>
                        <span class="device-online-pill is-offline">
                            <span class="pulse-dot"></span>
                            <span>لا توجد أجهزة متصلة حالياً</span>
                        </span>
                    </div>
                </div>`;
            return;
        }

        container.innerHTML = visibleIds.map((id, idx) => {
            const liveData = liveMap[id] || {};
            const snap = snapMap[id] || {};

            const label = liveData.label || snap.label || `الهاتف ${idx + 1}`;
            const modelVal = (liveData.deviceModel && liveData.deviceModel !== '--') ? liveData.deviceModel : (snap.deviceModel || '');
            const lastMs = Number(liveData.lastSeenMs || snap.lastSeenMs) || 0;
            const isOnline = Boolean(liveData.online) && ((Date.now() - lastMs) <= 90000);

            // البطارية: يأخذ القراءة الحية لو صحيحة، وإلا آخر قراءة محفوظة
            const hasLiveBatt = isValidNumber(liveData.batteryLevel);
            const batLvl = hasLiveBatt ? Number(liveData.batteryLevel) : (isValidNumber(snap.batteryLevel) ? Number(snap.batteryLevel) : NaN);
            const isCharging = hasLiveBatt ? Boolean(liveData.isCharging) : Boolean(snap.isCharging);

            let batHtml = '<span class="tele-chip"><i class="fa-solid fa-battery-half"></i> --%</span>';
            if (!isNaN(batLvl)) {
                let batIcon = batLvl > 75 ? 'fa-battery-full' : (batLvl > 35 ? 'fa-battery-half' : 'fa-battery-quarter');
                const batCls = batLvl <= 20 ? 'bat-low' : 'bat-good';
                const batText = isCharging ? `${batLvl}% ⚡` : `${batLvl}%`;
                if (isCharging) batIcon = 'fa-bolt';
                batHtml = `<span class="tele-chip ${batCls}"><i class="fa-solid ${batIcon}"></i> ${batText}</span>`;
            }

            // الشبكة
            const netVal = isValidNetwork(liveData.networkType) ? liveData.networkType : (snap.networkType || '--');
            const netIcon = netVal === 'Wi-Fi' ? 'fa-wifi' : 'fa-signal';

            // الإشارة
            const sigRaw = (liveData.signalLevel ?? liveData.signalStrength ?? snap.signalLevel);
            const sigChipHtml = (sigRaw !== undefined && sigRaw !== null && sigRaw !== '')
                ? `<span class="tele-chip"><i class="fa-solid fa-signal"></i> الإشارة: ${escapeHtml(String(sigRaw))}${typeof sigRaw === 'number' && sigRaw > 4 ? '%' : '/4'}</span>`
                : '';

            // السرعة
            const speedSource = (liveData.speedKmh !== undefined && liveData.speedKmh !== null) ? liveData.speedKmh
                : ((liveData.speed !== undefined && liveData.speed !== null) ? liveData.speed : snap.speedKmh);
            const speedRaw = Number(speedSource);
            const speedChipHtml = (speedSource !== undefined && speedSource !== null && !isNaN(speedRaw))
                ? `<span class="tele-chip"><i class="fa-solid ${speedRaw > 2 ? 'fa-car-side' : 'fa-person-standing'}"></i> ${speedRaw > 2 ? `${Math.round(speedRaw)} كم/س` : 'ثابت (0 كم/س)'}</span>`
                : '';

            // الشاشة
            const screenVal = (typeof liveData.screenOn === 'boolean') ? liveData.screenOn : snap.screenOn;
            const screenChipHtml = (typeof screenVal === 'boolean')
                ? `<span class="tele-chip"><i class="fa-solid ${screenVal ? 'fa-mobile-screen' : 'fa-moon'}"></i> الشاشة: ${screenVal ? 'مفتوحة' : 'مقفولة'}</span>`
                : '';

            // حالة المكالمة
            const inCallVal = (typeof liveData.inCall === 'boolean') ? liveData.inCall : snap.inCall;
            const inCallChipHtml = (typeof inCallVal === 'boolean')
                ? `<span class="tele-chip ${inCallVal ? 'in-call-active' : ''}"><i class="fa-solid ${inCallVal ? 'fa-phone-volume fa-beat' : 'fa-phone'}"></i> ${inCallVal ? 'في مكالمة الآن' : 'متاح'}</span>`
                : '';

            // آخر ظهور
            let lastSeenStr = '--';
            if (lastMs > 0) {
                const dt = new Date(lastMs);
                lastSeenStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')} ، ${dt.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
            }

            // الموقع GPS (من الحي أولاً، ثم المحفوظ)
            const [lLat, lLng] = extractDeviceCoords(liveData);
            const [sLat, sLng] = extractDeviceCoords(snap);
            const fLat = lLat || sLat;
            const fLng = lLng || sLng;
            const gpsUrl = liveData.mapsUrl || snap.mapsUrl || ((fLat && fLng) ? `https://maps.google.com/?q=${fLat},${fLng}` : '');
            const gpsChipHtml = gpsUrl
                ? `<a href="${escapeHtml(gpsUrl)}" target="_blank" rel="noopener noreferrer" class="gps-map-btn"><i class="fa-solid fa-location-dot"></i> موقع الهاتف الآن (GPS)</a>`
                : `<span class="tele-chip" style="opacity:0.7;"><i class="fa-solid fa-location-crosshairs"></i> الموقع: في انتظار الإشارة</span>`;

            const safeId = escapeHtml(id).replace(/'/g, "\\'");
            const safeLabel = escapeHtml(`${label}${modelVal ? ` (${modelVal})` : ''}`).replace(/'/g, "\\'");
            const removeBtnHtml = !isOnline
                ? `<button type="button" class="btn-remove-device" onclick="window.UnifiedTelemetry.removeDevice('${safeId}', '${safeLabel}')" title="إزالة الجهاز غير المتصل"><i class="fa-solid fa-xmark"></i></button>`
                : '';

            return `
                <div class="device-telemetry-card">
                    <div class="device-card-header">
                        <span class="device-card-title">
                            <i class="fa-solid fa-mobile-screen-button"></i>
                            ${escapeHtml(label)}
                            ${modelVal ? `<small style="opacity:.75; font-weight:700;" dir="ltr">(${escapeHtml(modelVal)})</small>` : ''}
                        </span>
                        <div class="device-status-actions">
                            <span class="device-online-pill ${isOnline ? 'is-online' : 'is-offline'}">
                                <span class="pulse-dot"></span>
                                <span>${isOnline ? 'متصل الآن (Live)' : 'غير متصل بالنظام'}</span>
                            </span>
                            ${removeBtnHtml}
                        </div>
                    </div>
                    <div class="telemetry-chips">
                        ${batHtml}
                        <span class="tele-chip"><i class="fa-solid ${netIcon}"></i> <span dir="ltr">${escapeHtml(netVal)}</span></span>
                        ${sigChipHtml}
                        ${speedChipHtml}
                        ${screenChipHtml}
                        ${inCallChipHtml}
                        <span class="tele-chip"><i class="fa-regular fa-clock"></i> آخر ظهور: <strong>${escapeHtml(lastSeenStr)}</strong></span>
                        ${gpsChipHtml}
                    </div>
                </div>`;
        }).join('');
    }

    async function doRemove(db, deviceId, label) {
        const hidden = getHiddenDevices();
        if (!hidden.includes(deviceId)) {
            hidden.push(deviceId);
            saveHiddenDevices(hidden);
        }
        delete cachedSnapMap[deviceId];
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(cachedSnapMap));
        try {
            if (db && deviceId) {
                await db.ref(`device_status/${deviceId}`).remove();
                await db.ref(`device_last_known_snapshot/${deviceId}`).remove();
            }
        } catch (err) {
            console.warn('Firebase delete failed:', err);
        }
        render();
    }

    window.UnifiedTelemetry = {
        init: function ({ db, targetId = 'deviceTelemetryBar', customConfirm = null }) {
            containerId = targetId;
            onConfirmCallback = customConfirm;
            this._db = db;

            if (!db || isInitialized) {
                render();
                return;
            }
            isInitialized = true;

            // 1. جلب آخر نسخة محفوظة من Firebase أولاً
            db.ref('device_last_known_snapshot').once('value').then(snap => {
                const serverSnap = snap.val();
                if (serverSnap && typeof serverSnap === 'object') {
                    cachedSnapMap = { ...cachedSnapMap, ...normalizeDevicesMap(serverSnap) };
                    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(cachedSnapMap));
                }
                render();
            });

            // 2. الاستماع الحي مع التحديث الذكي للـ Snapshot
            db.ref('device_status').on('value', snap => {
                latestLiveRaw = snap.val() || null;
                updateSnapshotCache(latestLiveRaw, db);
                render();
            });

            if (refreshTimer) clearInterval(refreshTimer);
            refreshTimer = setInterval(render, 10000);
        },

        removeDevice: function (deviceId, label) {
            const db = this._db;
            if (typeof onConfirmCallback === 'function') {
                onConfirmCallback(deviceId, label, () => doRemove(db, deviceId, label));
            } else if (confirm(`هل أنت متأكد من إزالة "${label}"؟\nسيتم حذفه من Firebase ولن يظهر مجدداً إلا إذا عاد متصلاً بالنظام.`)) {
                doRemove(db, deviceId, label);
            }
        },

        render: render
    };
})();
