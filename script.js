/**
 * EQUITY ONE CLOUD v4.0 (FIREBASE REAL-TIME)
 * Conexión a Base de Datos en la Nube
 */

// 1. IMPORTAR LIBRERÍAS DE GOOGLE (Desde CDN)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, doc, getDoc, setDoc, updateDoc, onSnapshot, addDoc, query, orderBy } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// 2. TU CONFIGURACIÓN (Extraída de tu imagen)
const firebaseConfig = {
  apiKey: "AIzaSyAWIEqKJBoIfhCxoCsSBvIorIg9d_Xatrk",
  authDomain: "equityone-397db.firebaseapp.com",
  projectId: "equityone-397db",
  storageBucket: "equityone-397db.firebasestorage.app",
  messagingSenderId: "919265265842",
  appId: "1:919265265842:web:50aed2c9885b6b177ae1db"
};

// 3. INICIALIZAR FIREBASE
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Estado Local (Para la UI)
let currentUserData = null;
let fundData = { cash: 0, inventory: 0, sharePrice: 100, totalShares: 0 };

// --- FUNCIONES GLOBALES (Para que el HTML pueda usarlas) ---
window.login = login;
window.register = register;
window.logout = logout;
window.toggleAuth = toggleAuth;
window.updateValuation = updateValuation;
window.saveConfig = saveConfig;
window.submitRequest = submitRequest;
window.processRequest = processRequest;
window.openUserRequest = openUserRequest;

// --- SISTEMA DE AUTENTICACIÓN ---

// Escuchar cambios de sesión (Login/Logout)
onAuthStateChanged(auth, async (user) => {
    if (user) {
        // Usuario logueado: Buscamos sus datos (Rol, Acciones)
        const docRef = doc(db, "users", user.uid);
        const docSnap = await getDoc(docRef);
        
        if (docSnap.exists()) {
            currentUserData = docSnap.data();
            currentUserData.uid = user.uid; // Guardar ID
            
            document.getElementById('authScreen').classList.add('hidden');
            document.getElementById('appContainer').classList.remove('hidden');
            
            // Iniciar Escuchas en Tiempo Real
            initRealTimeListeners();
        } else {
            console.error("Usuario autenticado pero sin datos en DB");
        }
    } else {
        // Usuario desconectado
        document.getElementById('authScreen').classList.remove('hidden');
        document.getElementById('appContainer').classList.add('hidden');
        currentUserData = null;
    }
});

async function login() {
    const email = document.getElementById('loginUser').value.trim(); // Usaremos email
    const pass = document.getElementById('loginPass').value.trim();
    
    // Pequeño truco para facilitar login con usuario simple (si no ponen @)
    const finalEmail = email.includes('@') ? email : `${email}@equityone.com`;

    try {
        await signInWithEmailAndPassword(auth, finalEmail, pass);
    } catch (error) {
        alert("Error: " + error.message);
    }
}

async function register() {
    const username = document.getElementById('regUser').value.trim();
    const pass = document.getElementById('regPass').value.trim();
    const email = `${username}@equityone.com`; // Email falso interno

    try {
        // 1. Crear en Auth
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        const user = userCredential.user;

        // 2. Definir Rol (El primero en registrarse con nombre 'admin' será Admin)
        const role = username.toLowerCase() === 'admin' ? 'admin' : 'user';

        // 3. Guardar datos en Firestore
        await setDoc(doc(db, "users", user.uid), {
            username: username,
            email: email,
            role: role,
            shares: 0,
            name: username
        });

        alert("Cuenta creada. Sesión iniciada.");
        // onAuthStateChanged se encargará del resto
    } catch (error) {
        alert("Error al registrar: " + error.message);
    }
}

function logout() {
    signOut(auth);
    location.reload();
}

function toggleAuth(mode) {
    if (mode === 'register') {
        document.getElementById('formLogin').classList.add('hidden');
        document.getElementById('formRegister').classList.remove('hidden');
    } else {
        document.getElementById('formLogin').classList.remove('hidden');
        document.getElementById('formRegister').classList.add('hidden');
    }
}

// --- ESCUCHAS EN TIEMPO REAL (EL CORAZÓN DE FIREBASE) ---

async function initRealTimeListeners() {
    // 1. Escuchar datos del FONDO (Precio, Caja)
    // Primero verificamos si existe el documento 'main', si no, lo creamos
    const fundRef = doc(db, "fund", "main");
    const fundSnap = await getDoc(fundRef);
    if(!fundSnap.exists()) {
        await setDoc(fundRef, { cash: 0, inventory: 0, totalShares: 0, sharePrice: 100 });
    }

    onSnapshot(fundRef, (doc) => {
        fundData = doc.data();
        updateUI(); // Refrescar pantalla cuando cambien los datos
    });

    // 2. Escuchar SOLICITUDES (Requests)
    const q = query(collection(db, "requests"), orderBy("date", "desc"));
    onSnapshot(q, (snapshot) => {
        const requests = [];
        snapshot.forEach((doc) => {
            requests.push({ id: doc.id, ...doc.data() });
        });
        renderRequests(requests);
        renderUserHistory(requests);
    });

    // 3. Escuchar MI USUARIO (Por si el admin me aprueba acciones)
    onSnapshot(doc(db, "users", currentUserData.uid), (doc) => {
        currentUserData = { ...currentUserData, ...doc.data() };
        updateUI();
    });
}

// --- ACTUALIZACIÓN DE UI ---

function updateUI() {
    // Header
    document.getElementById('headerTitle').innerText = "EquityOne Cloud";
    document.getElementById('roleBadge').innerText = currentUserData.role.toUpperCase();
    
    // Admin Dashboard
    if (currentUserData.role === 'admin') {
        document.getElementById('adminDashboard').classList.remove('hidden');
        document.getElementById('userDashboard').classList.add('hidden');
        
        document.getElementById('admNavDisplay').innerText = formatMoney(fundData.sharePrice);
        const aum = (fundData.cash || 0) + (fundData.inventory || 0);
        document.getElementById('admAumDisplay').innerText = formatMoney(aum);
    } 
    // User Dashboard
    else {
        document.getElementById('adminDashboard').classList.add('hidden');
        document.getElementById('userDashboard').classList.remove('hidden');
        
        const myBalance = (currentUserData.shares || 0) * fundData.sharePrice;
        document.getElementById('userShareCount').innerText = (currentUserData.shares || 0).toFixed(4) + " Acciones";
        document.getElementById('userBalanceDisplay').innerText = formatMoney(myBalance);
        document.getElementById('userNavDisplay').innerText = formatMoney(fundData.sharePrice);
    }
}

function renderRequests(requests) {
    if (currentUserData.role !== 'admin') return;

    const list = document.getElementById('requestsList');
    list.innerHTML = '';
    const pending = requests.filter(r => r.status === 'pending');
    document.getElementById('reqCount').innerText = pending.length;

    if (pending.length === 0) {
        list.innerHTML = '<div class="empty-msg" style="text-align:center; padding:20px; opacity:0.6">No hay solicitudes pendientes.</div>';
        return;
    }

    pending.forEach(req => {
        const div = document.createElement('div');
        div.className = 'req-card';
        const typeLabel = req.type === 'buy' ? 'Inversión' : 'Retiro';
        
        div.innerHTML = `
            <div class="req-info">
                <h4>${req.userName}</h4>
                <span>${typeLabel}: <strong>${formatMoney(req.amount)}</strong></span>
            </div>
            <div class="req-actions">
                <button class="btn-mini deny" onclick="processRequest('${req.id}', 'deny')"><i class="ph-bold ph-x"></i></button>
                <button class="btn-mini approve" onclick="processRequest('${req.id}', 'approve')"><i class="ph-bold ph-check"></i></button>
            </div>
        `;
        list.appendChild(div);
    });
}

function renderUserHistory(requests) {
    const list = document.getElementById('userHistoryList');
    list.innerHTML = '';
    
    // Filtrar solo mis solicitudes
    const myReqs = requests.filter(r => r.userId === currentUserData.uid);

    if (myReqs.length === 0) {
        list.innerHTML = '<div class="empty-msg" style="text-align:center; opacity:0.5">Sin movimientos.</div>';
        return;
    }

    myReqs.forEach(r => {
        const div = document.createElement('div');
        div.className = 'hist-item';
        let statusLabel = '';
        if(r.status === 'pending') statusLabel = '<span class="hist-status pending">Pendiente</span>';
        else if(r.status === 'approved') statusLabel = '<span class="hist-status approved">Aprobado</span>';
        else statusLabel = '<span class="hist-status" style="background:#ef4444; color:white">Rechazado</span>';

        div.innerHTML = `
            <div>
                <strong>${r.type === 'buy' ? 'Depósito' : 'Retiro'}</strong>
                <div style="font-size:0.75rem; opacity:0.7">${new Date(r.date).toLocaleDateString()}</div>
            </div>
            <div style="text-align:right">
                <div>${formatMoney(r.amount)}</div>
                ${statusLabel}
            </div>
        `;
        list.appendChild(div);
    });
}

// --- LÓGICA DE NEGOCIO (ADMIN) ---

async function updateValuation() {
    const c = parseFloat(document.getElementById('admCash').value);
    const i = parseFloat(document.getElementById('admInv').value);
    
    const updates = {};
    if (!isNaN(c)) updates.cash = c;
    if (!isNaN(i)) updates.inventory = i;

    // Calcular NAV
    // Nota: Necesitamos obtener el estado más reciente antes de calcular
    const currentFund = fundData; 
    const newAssets = (updates.cash !== undefined ? updates.cash : currentFund.cash) + 
                      (updates.inventory !== undefined ? updates.inventory : currentFund.inventory);
    
    if (currentFund.totalShares > 0) {
        updates.sharePrice = newAssets / currentFund.totalShares;
    }

    await updateDoc(doc(db, "fund", "main"), updates);
    closeModal('modalValuation');
}

async function saveConfig() {
    const price = parseFloat(document.getElementById('confPrice').value);
    if (!isNaN(price) && fundData.totalShares === 0) {
        await updateDoc(doc(db, "fund", "main"), { sharePrice: price });
        alert("Precio base actualizado.");
        closeModal('modalConfig');
    } else {
        alert("No se puede cambiar el precio base si ya hay acciones.");
    }
}

async function processRequest(reqId, action) {
    const reqRef = doc(db, "requests", reqId);
    const reqSnap = await getDoc(reqRef);
    const req = reqSnap.data();

    if (action === 'deny') {
        await updateDoc(reqRef, { status: 'rejected' });
    } else {
        // APROBAR
        const userRef = doc(db, "users", req.userId);
        const userSnap = await getDoc(userRef);
        const userData = userSnap.data();

        const fundRef = doc(db, "fund", "main");
        const price = fundData.sharePrice;
        const shares = req.amount / price;

        const fundUpdates = {};
        const userUpdates = {};

        if (req.type === 'buy') {
            fundUpdates.cash = (fundData.cash || 0) + req.amount;
            fundUpdates.totalShares = (fundData.totalShares || 0) + shares;
            userUpdates.shares = (userData.shares || 0) + shares;
        } else {
            // Retiro
            if ((fundData.cash || 0) < req.amount) {
                alert("No hay suficiente efectivo en caja.");
                return;
            }
            fundUpdates.cash = fundData.cash - req.amount;
            fundUpdates.totalShares = fundData.totalShares - shares;
            userUpdates.shares = userData.shares - shares;
        }

        // Ejecutar todas las actualizaciones
        await updateDoc(fundRef, fundUpdates);
        await updateDoc(userRef, userUpdates);
        await updateDoc(reqRef, { 
            status: 'approved', 
            processedPrice: price,
            processedShares: shares
        });
    }
}

// --- LÓGICA DE NEGOCIO (USUARIO) ---

let currentReqType = 'buy';
function openUserRequest(type) {
    currentReqType = type;
    document.getElementById('reqTitle').innerText = type === 'buy' ? 'Realizar Depósito' : 'Solicitar Retiro';
    document.getElementById('reqDesc').innerText = type === 'buy' ? '¿Cuánto dinero enviaste al fondo?' : '¿Cuánto dinero deseas retirar?';
    
    // Modales (window function)
    document.getElementById('modalUserReq').style.display = 'flex';
}

async function submitRequest() {
    const amount = parseFloat(document.getElementById('reqAmount').value);
    if (isNaN(amount) || amount <= 0) { alert("Monto inválido"); return; }

    if (currentReqType === 'sell') {
        const val = currentUserData.shares * fundData.sharePrice;
        if (amount > val) { alert("Saldo insuficiente"); return; }
    }

    await addDoc(collection(db, "requests"), {
        userId: currentUserData.uid,
        userName: currentUserData.username,
        type: currentReqType,
        amount: amount,
        status: 'pending',
        date: Date.now()
    });

    closeModal('modalUserReq');
    alert("Solicitud enviada.");
}


// --- UTILIDADES ---
function formatMoney(n) {
    return "$" + (n || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}
window.closeModal = (id) => { document.getElementById(id).style.display = 'none'; }
window.openModal = (id) => { document.getElementById(id).style.display = 'flex'; }
