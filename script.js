// ================= STATE MANAGEMENT =================
let fishData = JSON.parse(localStorage.getItem('fishData')) || [];
let editingIndex = null; 
let currentSidebarIndex = null; 
const standardTypes = ['Lele', 'Nila', 'Mas', 'Koi', 'Gabus'];

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', () => {
    renderFish();
    initSidebarResizer();
    initFeedButton();
});

// ================= HELPER FUNCTIONS =================
function saveToLocal() {
    try {
        localStorage.setItem('fishData', JSON.stringify(fishData));
    } catch (e) {
        // Menangkap error jika gambar terlalu besar untuk LocalStorage
        if (e.name === 'QuotaExceededError') {
            alert("Gambar terlalu besar! Penyimpanan penuh. Coba gunakan gambar dengan ukuran lebih kecil (di bawah 500KB).");
        } else {
            console.error("Gagal menyimpan:", e);
        }
    }
}

function getCalculatedAge(fish) {
    if (!fish.timestamp) return fish.age;
    const oneDay = 24 * 60 * 60 * 1000;
    const now = new Date().getTime();
    const diffDays = Math.floor((now - fish.timestamp) / oneDay);
    return parseInt(fish.age) + diffDays;
}

function checkCustomType() {
    const dropdown = document.getElementById('inputType');
    const customInput = document.getElementById('customTypeInput');
    if (dropdown.value === 'Lainnya') {
        customInput.classList.remove('hidden');
        customInput.focus();
    } else {
        customInput.classList.add('hidden');
    }
}

// ================= SIDEBAR RESIZER =================
function initSidebarResizer() {
    const sidebar = document.getElementById('sidebar');
    const resizer = document.getElementById('sidebarResizer');
    let isResizing = false;
    resizer.addEventListener('mousedown', () => { isResizing = true; document.body.style.cursor = 'ew-resize'; sidebar.style.transition = 'none'; });
    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const newWidth = document.body.clientWidth - e.clientX;
        if (newWidth > 300 && newWidth < 800) sidebar.style.width = `${newWidth}px`;
    });
    document.addEventListener('mouseup', () => { if(isResizing) { isResizing = false; document.body.style.cursor = 'default'; sidebar.style.transition = 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)'; } });
}

// ================= FEED BUTTON MANUAL =================
function initFeedButton() {
    const btn = document.getElementById('feedBtn');
    const statusText = document.getElementById('feedStatus');

    btn.addEventListener('click', function() {
        if(btn.disabled) return;
        btn.disabled = true;
        const originalContent = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memproses...';
        btn.classList.add('bg-orange-50', 'text-orange-600', 'border-orange-200');
        statusText.innerText = "MENGHUBUNGI ALAT...";
        statusText.className = "text-xs text-center mt-3 font-bold text-orange-500 animate-pulse";

        fetch("http://192.168.4.1/manual-feed", { method: "GET" }) 
        .then(res => { if(res.ok) { statusText.innerText = "Berhasil!"; statusText.classList.replace('text-orange-500', 'text-green-500'); } else throw new Error(); })
        .catch(() => { statusText.innerText = "Gagal Konek!"; statusText.classList.replace('text-orange-500', 'text-red-500'); })
        .finally(() => {
            setTimeout(() => {
                btn.innerHTML = originalContent;
                btn.disabled = false;
                btn.classList.remove('bg-orange-50', 'text-orange-600', 'border-orange-200');
                if(!statusText.innerText.includes("Gagal")) statusText.innerText = "Status: Siaga", statusText.className="text-xs text-center mt-3 font-medium text-slate-400";
            }, 2000);
        });
    });
}

// ================= LOGIC TOGGLE & SAVE (PERBAIKAN 1) =================

function toggleAutoSchedule() {
    // 1. Ambil status visual toggle saat ini
    const isChecked = document.getElementById('autoScheduleToggle').checked;
    const formContainer = document.getElementById('scheduleForm');
    const statusLabel = document.getElementById('autoStatusLabel');

    // 2. Update Tampilan (UI)
    if (isChecked) {
        formContainer.classList.remove('opacity-50', 'pointer-events-none');
        statusLabel.innerText = "ON";
        statusLabel.className = "text-xs font-bold text-blue-500";
    } else {
        formContainer.classList.add('opacity-50', 'pointer-events-none');
        statusLabel.innerText = "OFF";
        statusLabel.className = "text-xs font-bold text-slate-300";
    }

    // 3. PERBAIKAN: Langsung simpan status ke Memory & LocalStorage saat di-klik
    if (currentSidebarIndex !== null) {
        fishData[currentSidebarIndex].autoEnabled = isChecked;
        saveToLocal(); // Simpan ke browser
        renderFish();  // Update Grid (titik hijau)
        
        // Kirim sinyal update ke ESP32 segera
        const payload = {
            status: isChecked ? "ON" : "OFF",
            sesi: fishData[currentSidebarIndex].sessions,
            jadwal: fishData[currentSidebarIndex].schedules
        };
        sendDataToESP(payload);
    }
}

function saveSchedule() {
    if (currentSidebarIndex === null) return;
    
    // Ambil Data dari Form
    const sessionCount = parseInt(document.getElementById('sessionCount').value);
    const timeInputs = document.getElementsByName('scheduleTime');
    let newSchedules = [];
    timeInputs.forEach(input => { if(input.value) newSchedules.push(input.value); });
    
    // Ambil Status Toggle
    const isToggleActive = document.getElementById('autoScheduleToggle').checked;

    // Simpan ke Memory
    fishData[currentSidebarIndex].sessions = sessionCount;
    fishData[currentSidebarIndex].schedules = newSchedules;
    fishData[currentSidebarIndex].autoEnabled = isToggleActive; 
    
    // Simpan Permanen
    saveToLocal();
    renderFish(); 

    // Kirim ke ESP32
    const payload = { status: isToggleActive ? "ON" : "OFF", sesi: sessionCount, jadwal: newSchedules };
    sendDataToESP(payload);

    // Animasi Tombol
    const btn = event.target.closest('button');
    const originalText = btn.innerHTML;
    btn.innerHTML = `<i class="fa-solid fa-check mr-2"></i> ${isToggleActive ? 'Jadwal Aktif' : 'Disimpan'}`;
    btn.classList.replace('bg-slate-800', 'bg-green-500');
    setTimeout(() => { btn.innerHTML = originalText; btn.classList.replace('bg-green-500', 'bg-slate-800'); }, 2000);
}

function sendDataToESP(data) {
    fetch("http://192.168.4.1/update-jadwal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(()=>{});
}

// ================= RENDER UI =================
function renderFish() {
    const grid = document.getElementById('fishGrid');
    while (grid.children.length > 1) { grid.removeChild(grid.lastChild); }

    fishData.forEach((fish, index) => {
        const currentAge = getCalculatedAge(fish);
        const card = document.createElement('div');
        card.className = "glass glass-card rounded-3xl overflow-hidden cursor-pointer group relative transition-all duration-300 h-[280px] flex flex-col";
        card.onclick = () => openSidebar(index);
        
        const statusDot = fish.autoEnabled ? 
            '<span class="absolute top-4 right-4 w-3 h-3 bg-green-400 rounded-full shadow-[0_0_10px_rgba(74,222,128,0.8)] z-10 animate-pulse" title="Otomatis ON"></span>' : '';

        card.innerHTML = `
            ${statusDot}
            <div class="h-40 overflow-hidden relative">
                <img src="${fish.image}" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700">
                <div class="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
                <div class="absolute bottom-4 left-4">
                    <h3 class="text-white font-bold text-2xl tracking-wide drop-shadow-sm">${fish.type}</h3>
                </div>
            </div>
            <div class="p-5 flex-1 flex flex-col justify-between bg-white/40">
                <div class="flex items-center gap-2 text-slate-600 font-medium">
                    <div class="w-8 h-8 rounded-full bg-blue-100/50 flex items-center justify-center text-blue-600">
                        <i class="fa-solid fa-calendar-day text-xs"></i>
                    </div>
                    <span>${currentAge} Hari</span>
                </div>
                
                <div class="flex justify-between items-end border-t border-white/50 pt-3">
                    <div>
                        <p class="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Populasi</p>
                        <p class="text-lg font-bold text-slate-700">${fish.qty} <span class="text-xs font-normal">Ekor</span></p>
                    </div>
                    
                    <div class="flex gap-2 opacity-0 group-hover:opacity-100 transition-all translate-y-2 group-hover:translate-y-0">
                         <button onclick="event.stopPropagation(); editFish(${index})" class="w-8 h-8 rounded-full bg-white text-blue-500 shadow-sm hover:bg-blue-500 hover:text-white transition-colors flex items-center justify-center"><i class="fa-solid fa-pen"></i></button>
                         <button onclick="event.stopPropagation(); deleteFish(${index})" class="w-8 h-8 rounded-full bg-white text-red-400 shadow-sm hover:bg-red-500 hover:text-white transition-colors flex items-center justify-center"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}

// ================= CRUD GAMBAR PERMANEN (PERBAIKAN 2) =================

function saveFish(e) {
    e.preventDefault();
    let typeValue = document.getElementById('inputType').value;
    if (typeValue === 'Lainnya') typeValue = document.getElementById('customTypeInput').value.trim() || alert("Isi nama ikan!");
    
    const age = document.getElementById('inputAge').value;
    const qty = document.getElementById('inputQty').value;
    const imgInput = document.getElementById('inputImage');
    const currentPreviewSrc = document.getElementById('imagePreviewImg').src;
    
    if(!age || !qty) return;

    // Helper untuk menyimpan data setelah gambar diproses
    const saveData = (imgSrc) => {
        const fishObj = {
            id: editingIndex !== null ? fishData[editingIndex].id : Date.now(),
            type: typeValue, age: parseInt(age), qty: qty, image: imgSrc, timestamp: new Date().getTime(),
            autoEnabled: editingIndex !== null ? fishData[editingIndex].autoEnabled : false,
            sessions: editingIndex !== null ? fishData[editingIndex].sessions : 1,
            schedules: editingIndex !== null ? fishData[editingIndex].schedules : ["08:00"]
        };

        if (editingIndex !== null) fishData[editingIndex] = fishObj; else fishData.push(fishObj);
        saveToLocal(); // Simpan Base64 ke LocalStorage
        renderFish(); 
        closeModal();
    };

    // LOGIKA PROSES GAMBAR (Base64)
    if (imgInput.files && imgInput.files[0]) {
        // Jika ada file upload baru, baca sebagai DataURL (Base64)
        const reader = new FileReader();
        reader.onload = function(e) {
            // e.target.result adalah string panjang yang mewakili gambar
            saveData(e.target.result); 
        };
        reader.readAsDataURL(imgInput.files[0]);
    } else {
        // Jika tidak ada upload baru
        let finalImageSrc = currentPreviewSrc;
        // Jika preview masih kosong atau masih link lokal default, pakai gambar internet
        if (!finalImageSrc || finalImageSrc === "" || finalImageSrc.includes(window.location.href)) {
             finalImageSrc = "https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?w=500&auto=format&fit=crop&q=60";
        }
        saveData(finalImageSrc);
    }
}

function editFish(index) {
    editingIndex = index;
    const data = fishData[index];
    document.getElementById('modalTitle').innerText = "Edit Kolam";
    const dropdown = document.getElementById('inputType');
    const customInput = document.getElementById('customTypeInput');
    if (standardTypes.includes(data.type)) { dropdown.value = data.type; customInput.classList.add('hidden'); } 
    else { dropdown.value = "Lainnya"; customInput.value = data.type; customInput.classList.remove('hidden'); }
    document.getElementById('inputAge').value = getCalculatedAge(data);
    document.getElementById('inputQty').value = data.qty;
    
    // Load gambar dari memori
    document.getElementById('imagePreviewImg').src = data.image;
    document.getElementById('imagePreviewContainer').classList.remove('hidden');
    document.getElementById('imageUploadPlaceholder').classList.add('hidden');
    openModalCommon();
}

function deleteFish(index) { if(confirm("Hapus kolam ini?")) { fishData.splice(index, 1); saveToLocal(); renderFish(); if(currentSidebarIndex===index) closeSidebar(); } }
function openModalCommon() { document.getElementById('fishFormModal').classList.remove('hidden'); document.getElementById('fishFormModal').classList.add('flex'); }
function openModalForAdd() { editingIndex = null; document.getElementById('modalTitle').innerText = "Kolam Baru"; document.querySelector('form').reset(); document.getElementById('customTypeInput').classList.add('hidden'); document.getElementById('imagePreviewContainer').classList.add('hidden'); document.getElementById('imageUploadPlaceholder').classList.remove('hidden'); openModalCommon(); }
function closeModal() { document.getElementById('fishFormModal').classList.add('hidden'); document.getElementById('fishFormModal').classList.remove('flex'); }

// Preview Image hanya untuk visual sementara
function previewImage(input) { 
    if(input.files && input.files[0]) { 
        const reader = new FileReader(); 
        reader.onload = (e) => { 
            document.getElementById('imagePreviewImg').src = e.target.result; 
            document.getElementById('imagePreviewContainer').classList.remove('hidden'); 
            document.getElementById('imageUploadPlaceholder').classList.add('hidden'); 
        }; 
        reader.readAsDataURL(input.files[0]); 
    } 
}

function openSidebar(index) {
    currentSidebarIndex = index; const fish = fishData[index];
    document.getElementById('sidebarTitle').innerText = fish.type;
    document.getElementById('sidebarAge').innerText = getCalculatedAge(fish);
    document.getElementById('sidebarQty').innerText = fish.qty;
    document.getElementById('sidebarImage').src = fish.image;
    document.getElementById('sessionCount').value = fish.sessions || 1;
    generateSessionInputs(fish.schedules);
    const toggle = document.getElementById('autoScheduleToggle');
    toggle.checked = fish.autoEnabled || false;
    toggleAutoSchedule(); // Set visual toggle
    document.getElementById('sidebar').classList.remove('translate-x-full');
    document.getElementById('sidebarOverlay').classList.remove('hidden');
}
function closeSidebar() { currentSidebarIndex = null; document.getElementById('sidebar').classList.add('translate-x-full'); document.getElementById('sidebarOverlay').classList.add('hidden'); }
function generateSessionInputs(existing=[]) {
    const count = parseInt(document.getElementById('sessionCount').value) || 1;
    const container = document.getElementById('sessionContainer');
    container.innerHTML = '';
    for(let i=0; i<count; i++) {
        const div = document.createElement('div');
        div.className = "flex items-center gap-3 animate-fadeIn";
        div.innerHTML = `<span class="text-xs font-bold text-slate-400 uppercase w-12">Sesi ${i+1}</span><input type="time" name="scheduleTime" value="${existing[i]||"08:00"}" class="flex-1 bg-white border border-slate-200 rounded-xl p-3 text-slate-700 font-medium focus:ring-2 focus:ring-blue-400 outline-none">`;
        container.appendChild(div);
    }
}