(function () {
  const $ = id => document.getElementById(id);
  const box = $('searchResultsBox'), filterSel = $('searchFilterType');
  const NAMELESS = 'مريض (';

  /* ===== عناصر الواجهة: الترتيب + استيراد ملف ===== */
  const sortSel = document.createElement('select');
  sortSel.className = 'main-input';
  sortSel.innerHTML = '<option value="newest">الأحدث أولاً</option><option value="alpha">ترتيب أبجدي</option>';
  filterSel.after(sortSel);
  const css = document.createElement('style');
  css.textContent = '@media(min-width:769px){.search-bar-grid{grid-template-columns:1fr 170px 150px auto}}';
  document.head.appendChild(css);

  const fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.hidden = true; fileInput.multiple = true;
  fileInput.accept = '.xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt,.vcf,.json,.xml,.html,.pdf,.docx';
  const btn = document.createElement('button');
  btn.className = 'btn-primary';
  btn.innerHTML = '<i class="fa-solid fa-file-import"></i> استيراد ملف أرقام';
  btn.onclick = () => fileInput.click();
  document.querySelector('[onclick="openNewNumberModal()"]').after(btn, fileInput);

  /* ===== الأرقام بدون اسم تفضل منفصلة عن بعضها ===== */
  const origExtract = window.extractAndCleanPatientContact;
  window.extractAndCleanPatientContact = (n, p) => {
    const r = origExtract(n, p);
    if (r.name === 'مريض' && r.phone) r.name = NAMELESS + r.phone + ')';
    return r;
  };

  /* ===== تاريخ/ترتيب كل مريض ===== */
  function ranks() {
    const map = new Map();
    const add = (item, order) => {
      if (!item) return;
      const c = extractAndCleanPatientContact(item.name, item.phone);
      const raw = item.createdAt || item.updatedAt || item.timestamp || item.createdDate || item.date || item.dateStr;
      const time = (typeof raw === 'number' ? raw : Date.parse(raw)) || 0;
      [normalizeArabicName(c.name), c.phone].filter(Boolean).forEach(k => {
        const old = map.get(k) || { time: 0, order: -1 };
        map.set(k, { time: Math.max(old.time, time), order: Math.max(old.order, order) });
      });
    };
    (window.localCardsCache || []).forEach((it, i) => add(it, i));
    Object.values(window.cardsIndexRaw || {}).forEach(it => add(it, -1));
    Object.values(window.savedPharmacyPhones || {}).forEach(it => add(it, -1));
    return map;
  }

  const origBuild = window.buildUnifiedDirectory;
  window.buildUnifiedDirectory = () => {
    origBuild();
    const r = ranks();
    const named = new Set(window.unifiedPatientsDirectory.filter(p => !p.name.startsWith(NAMELESS)).map(p => p.phone));
    window.unifiedPatientsDirectory = window.unifiedPatientsDirectory.filter(p => !p.name.startsWith(NAMELESS) || !named.has(p.phone));
    window.unifiedPatientsDirectory.forEach(p => p.rank = r.get(p.norm) || r.get(p.phone) || { time: 0, order: -1 });
    $('directoryCountBadge').innerText = `${window.unifiedPatientsDirectory.length} مريض مسجل`;
    if (box.style.display === 'block') runPatientSearch(true);
  };

  /* ===== عرض كل المرضى (على دفعات مع السكرول) ===== */
  const origSearch = window.runPatientSearch;
  let limit = 120, lastKey = '';
  window.runPatientSearch = (show) => {
    const q = searchInputEl.value.trim(), f = filterSel.value;
    const key = [q, f, sortSel.value].join('|');
    if (key !== lastKey) { limit = 120; lastKey = key; box.scrollTop = 0; }
    const nq = normalizeArabicName(q), dq = convertToEnglishNumbers(q).replace(/\D/g, '');
    const all = window.unifiedPatientsDirectory;
    const list = all.filter(p =>
      !(f === 'has_phone' && !p.phone) && !(f === 'missing_phone' && p.phone) &&
      (!q || (nq && p.norm.includes(nq)) || (dq && p.phone && p.phone.includes(dq))));
    list.sort(sortSel.value === 'alpha'
      ? (a, b) => a.name.startsWith(NAMELESS) - b.name.startsWith(NAMELESS) || a.name.localeCompare(b.name, 'ar')
      : (a, b) => b.rank.time - a.rank.time || b.rank.order - a.rank.order);
    if (!list.length) return origSearch(show);
    const top = box.scrollTop;
    let html = '';
    for (let i = 0; i < Math.min(limit, list.length); i += 40) {
      window.unifiedPatientsDirectory = list.slice(i, i + 40);
      origSearch(show);
      html += box.innerHTML;
    }
    window.unifiedPatientsDirectory = all;
    box.innerHTML = html;
    box.scrollTop = top;
  };
  sortSel.onchange = () => runPatientSearch(true);
  box.addEventListener('scroll', () => {
    if (box.scrollTop + box.clientHeight > box.scrollHeight - 200 && limit < window.unifiedPatientsDirectory.length) {
      limit += 120; runPatientSearch(true);
    }
  });

  /* ===== سحب أحدث كروت في كل مرة تفتح الصفحة ===== */
  const origSync = window.syncPatientsDatabase;
  window.syncPatientsDatabase = async (force) => {
    await origSync(force);
    if (!force) origSync(true);
  };

  const origWa = window.openWhatsAppQuick;
  window.openWhatsAppQuick = (phone, name) => origWa(phone, name.startsWith(NAMELESS) ? 'بحضرتك' : name);

  /* ===== استيراد الملفات ===== */
  const load = src => new Promise((ok, bad) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => { s.remove(); bad(); };
    document.head.appendChild(s);
  });
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/';

  async function readText(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (['xlsx', 'xls', 'xlsm', 'ods'].includes(ext)) {
      await load(CDN + 'xlsx/0.18.5/xlsx.full.min.js');
      const wb = XLSX.read(await file.arrayBuffer());
      return wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }).map(r => r.join(' | ')).join('\n')).join('\n');
    }
    if (ext === 'docx') {
      await load(CDN + 'mammoth/1.6.0/mammoth.browser.min.js');
      return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    if (ext === 'pdf') {
      await load(CDN + 'pdf.js/3.11.174/pdf.min.js');
      pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.js/3.11.174/pdf.worker.min.js';
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      let out = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await (await pdf.getPage(i)).getTextContent();
        out += page.items.map(t => t.str).join(' ') + '\n';
      }
      return out;
    }
    if (['csv', 'tsv', 'txt', 'vcf', 'json', 'xml', 'html'].includes(ext)) return file.text();
    throw new Error('unsupported');
  }

  function findPhones(text) {
    const re = /(^|\D)((?:(?:\+|00)?20[ .\-]?|0)?1[0125](?:[ .\-]?\d){8})(?!\d)/g;
    return [...convertToEnglishNumbers(text).matchAll(re)]
      .map(m => cleanPhoneNumber(m[2].replace(/[^\d+]/g, '').replace(/^00/, '+')))
      .filter(p => /^01[0125]\d{8}$/.test(p));
  }

  fileInput.onchange = async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (!db || !files.length) return;
    showSyncStatus('جاري قراءة الملف...');
    const found = new Set(), failed = [];
    for (const file of files) {
      try { findPhones(await readText(file)).forEach(p => found.add(p)); }
      catch (e) { failed.push(file.name); }
    }
    const existing = new Set(window.unifiedPatientsDirectory.map(p => p.phone));
    const fresh = [...found].filter(p => !existing.has(p));
    try {
      for (let i = 0; i < fresh.length; i += 500) {
        const batch = {};
        fresh.slice(i, i + 500).forEach(p => batch['num_' + p] = {
          name: '', phone: p, addedBy: window.currentUserProfile.name, updatedAt: Date.now(), source: 'import'
        });
        await db.ref('pharmacy_patient_phones').update(batch);
      }
    } catch (e) {
      return showAppToast('تعذر الحفظ، راجع صلاحيات Firebase', true);
    }
    if (fresh.length) logCallCenterAudit(`استيراد ${fresh.length} رقم من ملف`);
    if (failed.length) return showAppToast(`أضيف ${fresh.length} رقم، وتعذر قراءة: ${failed.join('، ')}`, true);
    showAppToast(`أضيف ${fresh.length} رقم، ومكرر ${found.size - fresh.length}`);
    sortSel.value = 'newest'; filterSel.value = 'all'; searchInputEl.value = '';
    runPatientSearch(true);
  };
})();