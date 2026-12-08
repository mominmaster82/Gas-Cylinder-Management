import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  getDocs,
  writeBatch,
  runTransaction
} from 'firebase/firestore';
import {
  Flame,
  Users,
  ShoppingCart,
  RotateCcw,
  FileText,
  Printer,
  Plus,
  Search,
  Store,
  Phone,
  MapPin,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  TrendingUp,
  Package,
  CreditCard,
  ShieldCheck,
  Clock,
  Ban,
  LogOut,
  Mail,
  Lock,
  UserCheck,
  RefreshCw,
  X,
  Building2,
  Layers,
  MailCheck,
  Send,
  PlayCircle
} from 'lucide-react';

// ==========================================
// Firebase Initialization (Mandatory Rules)
// ==========================================
const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID
      };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'gas-cylinder-pos';

// ==========================================
// Helper Functions (Bengali Digits & Dates)
// ==========================================
const toBn = (num) => {
  if (num === null || num === undefined) return '০';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[d]);
};

const formatCurrency = (amount) => {
  const num = Number(amount) || 0;
  return '৳ ' + toBn(num.toLocaleString('en-IN'));
};

const formatDate = (isoString) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  const options = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  return date.toLocaleDateString('bn-BD', options);
};

const getTodayDateString = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDefaultApprovalDate = () => {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getApprovalExpiryDate = (shop) => {
  if (!shop?.approvalExpiresAt) return null;
  const date =
    typeof shop.approvalExpiresAt.toDate === 'function'
      ? shop.approvalExpiresAt.toDate()
      : new Date(shop.approvalExpiresAt);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatApprovalExpiryDate = (shop) => {
  const date = getApprovalExpiryDate(shop);
  if (!date) return '';
  return date.toLocaleDateString('bn-BD', { year: 'numeric', month: 'short', day: 'numeric' });
};

const getApprovalExpiryInputValue = (shop) => {
  const date = getApprovalExpiryDate(shop);
  if (!date) return getDefaultApprovalDate();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const isApprovalExpired = (shop) => {
  const date = getApprovalExpiryDate(shop);
  return Boolean(date && date.getTime() < Date.now());
};

const DEFAULT_BRANDS = [
  'বসুন্ধরা এলপিজি (১২ কেজি)',
  'ওমেরা এলপিজি (১২ কেজি)',
  'যমুনা স্পেসটেক (১২ কেজি)',
  'ফ্রেশ এলপিজি (১২ কেজি)',
  'পেট্রোম্যাক্স এলপিজি (১২ কেজি)',
  'টোটালগ্যাস (১২ কেজি)',
  'বেক্সিমকো এলপিজি (১২ কেজি)',
  'লাফস গ্যাস (১২ কেজি)',
  'ইন্ডাস্ট্রিয়াল সিলিন্ডার (৩৫ কেজি)',
  'ইন্ডাস্ট্রিয়াল সিলিন্ডার (৪৫ কেজি)'
];

// ==========================================
// Main Application Component
// ==========================================
export default function App() {
  // Auth & Shop Profile State
  const [authUser, setAuthUser] = useState(null);
  const [shopProfile, setShopProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const demoModeRef = useRef(false);

  // Navigation & UI State
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard, pos, return, customers, ledger, settings
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [printData, setPrintData] = useState(null);
  const [toast, setToast] = useState(null);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);

  // Tenant-Isolated Data Collections
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [customBrands, setCustomBrands] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [supplierPayments, setSupplierPayments] = useState([]);
  const [inventory, setInventory] = useState([]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  };

  // 1. Listen to Firebase Authentication State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (demoModeRef.current) return;
      setAuthUser(currentUser);
      if (!currentUser) {
        setShopProfile(null);
        setCustomers([]);
        setTransactions([]);
        setCustomBrands([]);
        setInventory([]);
        setSuppliers([]);
        setPurchases([]);
        setSupplierPayments([]);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Listen to Authenticated User's Shop Profile (RULE 1 & RULE 3)
  useEffect(() => {
    if (!authUser) return;
    if (demoModeRef.current) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const shopDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'shops', authUser.uid);

    const unsubProfile = onSnapshot(
      shopDocRef,
      async (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          // Auto-sync if Firebase Auth emailVerified is true while Firestore still says unverified
          if (authUser.emailVerified && (!data.emailVerified || data.status === 'unverified')) {
            await updateDoc(shopDocRef, {
              emailVerified: true,
              status: 'pending',
              verifiedAt: new Date().toISOString()
            });
          }
          setShopProfile({ uid: authUser.uid, ...data });
        } else {
          if (authUser.email === 'mominmaster82@gmail.com') {
            await setDoc(shopDocRef, {
              uid: authUser.uid,
              email: authUser.email,
              emailVerified: true,
              role: 'super_admin',
              status: 'approved',
              createdAt: new Date().toISOString()
            });
            return;
          }
          setShopProfile(null);
        }
        setLoading(false);
      },
      (err) => {
        console.error('Shop profile listener error:', err);
        setLoading(false);
      }
    );

    return () => unsubProfile();
  }, [authUser]);

  // 3. Strictly Isolated Tenant Data Fetching (ONLY runs when role === 'shop_owner' AND emailVerified === true AND status === 'approved')
  useEffect(() => {
    if (isDemoMode) return;
    if (
      !authUser ||
      !shopProfile ||
      shopProfile.role !== 'shop_owner' ||
      !shopProfile.emailVerified ||
      shopProfile.status !== 'approved' ||
      !shopProfile.tenantId
    ) {
      setCustomers([]);
      setTransactions([]);
      setCustomBrands([]);
      setInventory([]);
      setSuppliers([]);
      setPurchases([]);
      setSupplierPayments([]);
      return;
    }

    const tenantId = shopProfile.tenantId;

    // Isolated Customers Path
    const customersCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_customers`);
    const unsubCustomers = onSnapshot(
      customersCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setCustomers(list);
      },
      (err) => console.error('Tenant customers error:', err)
    );

    // Isolated Transactions Path
    const txCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_transactions`);
    const unsubTx = onSnapshot(
      txCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setTransactions(list);
      },
      (err) => console.error('Tenant transactions error:', err)
    );

    // Isolated Custom Brands Path
    const brandsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_brands`);
    const unsubBrands = onSnapshot(
      brandsCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).filter((item) => item.name);
        setCustomBrands(list);
      },
      (err) => console.error('Tenant brands error:', err)
    );

    // Isolated Inventory Path
    const inventoryCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`);
    const unsubInventory = onSnapshot(
      inventoryCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.brand || '').localeCompare(b.brand || ''));
        setInventory(list);
      },
      (err) => console.error('Tenant inventory error:', err)
    );

    const suppliersCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_suppliers`);
    const unsubSuppliers = onSnapshot(
      suppliersCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        setSuppliers(list);
      },
      (err) => console.error('Tenant suppliers error:', err)
    );

    const purchasesCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_purchases`);
    const unsubPurchases = onSnapshot(
      purchasesCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setPurchases(list);
      },
      (err) => console.error('Tenant purchases error:', err)
    );

    const supplierPaymentsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_supplierPayments`);
    const unsubSupplierPayments = onSnapshot(
      supplierPaymentsCol,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setSupplierPayments(list);
      },
      (err) => console.error('Tenant supplier payments error:', err)
    );

    return () => {
      unsubCustomers();
      unsubTx();
      unsubBrands();
      unsubInventory();
      unsubSuppliers();
      unsubPurchases();
      unsubSupplierPayments();
    };
  }, [authUser, shopProfile, isDemoMode]);

  const allBrands = useMemo(() => {
    return Array.from(new Set([...DEFAULT_BRANDS, ...customBrands.map((brand) => brand.name).filter(Boolean)]));
  }, [customBrands]);

  // Keep selectedCustomer synchronized with live updates
  useEffect(() => {
    if (selectedCustomer) {
      const updated = customers.find((c) => c.id === selectedCustomer.id);
      if (updated) setSelectedCustomer(updated);
    }
  }, [customers]);

  // ==========================================
  // Logout Handler
  // ==========================================
  const handleEnterDemoShop = () => {
    demoModeRef.current = true;
    setIsDemoMode(true);
    setLoading(false);
    setAuthUser({ uid: 'demo-user', emailVerified: true });
    setShopProfile({
      uid: 'demo-user',
      tenantId: 'demo-user',
      role: 'shop_owner',
      status: 'approved',
      emailVerified: true,
      shopName: 'মেসার্স মদিনা এলপিজি গ্যাস হাউস (ডেমো)',
      ownerName: 'মোঃ আব্দুল করিম',
      phone: '০১৭১১-২২৩৩৪৪',
      address: 'স্টেশন রোড, সদর বাজার'
    });

    const now = new Date();
    const createdAt = now.toISOString();
    setCustomers([
      {
        id: 'demo-customer-1',
        name: 'রহিম ট্রেডার্স',
        phone: '০১৭০০-১২৩৪৫৬',
        address: 'নতুন বাজার',
        dueAmount: 1850,
        emptyDue: 2
      },
      {
        id: 'demo-customer-2',
        name: 'করিম মিষ্টান্ন ভান্ডার',
        phone: '০১৮০০-৬৫৪৩২১',
        address: 'স্টেশন রোড',
        dueAmount: 0,
        emptyDue: 0
      }
    ]);
    setTransactions([
      {
        id: 'demo-sale-1',
        type: 'SALE',
        customerId: 'demo-customer-1',
        customerName: 'রহিম ট্রেডার্স',
        customerPhone: '০১৭০০-১২৩৪৫৬',
        brand: 'বসুন্ধরা এলপিজি (১২ কেজি)',
        qtySold: 3,
        unitPrice: 1650,
        totalAmount: 4950,
        paidAmount: 3100,
        balanceAfterDue: 1850,
        emptyReturned: 1,
        balanceAfterEmpty: 2,
        createdAt
      }
    ]);
    setCustomBrands([]);
    setInventory([
      {
        id: 'demo-inventory-1',
        brand: 'বসুন্ধরা এলপিজি (১২ কেজি)',
        stock: 24,
        wholesalePrice: 1450,
        retailPrice: 1650
      },
      {
        id: 'demo-inventory-2',
        brand: 'ওমেরা এলপিজি (১২ কেজি)',
        stock: 18,
        wholesalePrice: 1470,
        retailPrice: 1680
      }
    ]);
    setSuppliers([
      {
        id: 'demo-supplier-1',
        name: 'স্মার্ট এলপিজি ডিস্ট্রিবিউশন',
        phone: '০১৯০০-১১১২২২',
        dueAmount: 0
      }
    ]);
    setPurchases([]);
    setSupplierPayments([]);
    showToast('ডেমো দোকান ড্যাশবোর্ডে স্বাগতম!');
  };

  const handleLogout = async () => {
    if (demoModeRef.current) {
      demoModeRef.current = false;
      setIsDemoMode(false);
      setAuthUser(null);
      setShopProfile(null);
      setActiveTab('dashboard');
      setSelectedCustomer(null);
      setCustomers([]);
      setTransactions([]);
      setCustomBrands([]);
      setInventory([]);
      setSuppliers([]);
      setPurchases([]);
      setSupplierPayments([]);
      showToast('ডেমো মোড বন্ধ হয়েছে');
      return;
    }
    try {
      await signOut(auth);
      setActiveTab('dashboard');
      setSelectedCustomer(null);
      showToast('সফলভাবে লগআউট সম্পন্ন হয়েছে');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // ==========================================
  // Dashboard Aggregated Metrics (Tenant Scoped)
  // ==========================================
  const stats = useMemo(() => {
    const todayStr = getTodayDateString();
    let todaySalesAmount = 0;
    let todayEmptyReturned = 0;
    let todayCylindersSold = 0;

    transactions.forEach((tx) => {
      const txDate = (tx.createdAt || '').split('T')[0];
      if (txDate === todayStr) {
        if (tx.type === 'SALE') {
          todaySalesAmount += Number(tx.totalAmount || 0);
          todayCylindersSold += Number(tx.qtySold || 0);
        }
        todayEmptyReturned += Number(tx.emptyReturned || 0);
      }
    });

    const totalDueAmount = customers.reduce((sum, c) => sum + (Number(c.dueAmount) || 0), 0);
    const totalEmptyDue = customers.reduce((sum, c) => sum + (Number(c.emptyDue) || 0), 0);

    return {
      todaySalesAmount,
      todayEmptyReturned,
      todayCylindersSold,
      totalDueAmount,
      totalEmptyDue,
      totalCustomers: customers.length
    };
  }, [customers, transactions]);


  // ==========================================
  // Print Trigger Helper
  // ==========================================
  const triggerPrint = (type, data) => {
    setPrintData({ type, data });
    setTimeout(() => {
      window.print();
    }, 300);
  };

  // ==========================================
  // 1. Loading Screen
  // ==========================================
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-white">
        <div className="w-16 h-16 bg-emerald-600 rounded-2xl flex items-center justify-center shadow-lg animate-bounce mb-4">
          <Flame className="w-9 h-9 text-white" />
        </div>
        <h2 className="text-xl font-bold">সিস্টেম যাচাই ও লোড হচ্ছে...</h2>
        <p className="text-slate-400 text-sm mt-1">অনুগ্রহ করে অপেক্ষা করুন</p>
      </div>
    );
  }

  // ==========================================
  // 2. Unauthenticated Screen (Email Login, Registration & Sandbox Demo)
  // ==========================================
  if (!authUser || !shopProfile) {
    return (
      <>
        {toast && <ToastBanner toast={toast} />}
        <AuthScreen showToast={showToast} onEnterDemoShop={handleEnterDemoShop} />
      </>
    );
  }

  // ==========================================
  // 3. Super Admin Panel (role === 'super_admin')
  // ==========================================
  if (shopProfile.role === 'super_admin') {
    return (
      <>
        {toast && <ToastBanner toast={toast} />}
        <SuperAdminDashboard
          adminProfile={shopProfile}
          onLogout={handleLogout}
          showToast={showToast}
        />
      </>
    );
  }

  // ==========================================
  // 4. STEP 2: EMAIL VERIFICATION GATE
  // Blocks unverified users & prevents Super Admin notification until verified
  // ==========================================
  if (!shopProfile.emailVerified || shopProfile.status === 'unverified') {
    return (
      <>
        {toast && <ToastBanner toast={toast} />}
        <EmailVerificationScreen
          authUser={authUser}
          shopProfile={shopProfile}
          onLogout={handleLogout}
          showToast={showToast}
        />
      </>
    );
  }

  // ==========================================
  // 5. STEP 4: PENDING / SUSPENDED APPROVAL GATE
  // ==========================================
  if (
    shopProfile.status !== 'approved' ||
    isApprovalExpired(shopProfile)
  ) {
    return (
      <>
        {toast && <ToastBanner toast={toast} />}
        <ApprovalWaitingScreen
          shopProfile={shopProfile}
          onLogout={handleLogout}
          showToast={showToast}
          isExpired={isApprovalExpired(shopProfile)}
        />
      </>
    );
  }

  // ==========================================
  // 6. APPROVED SHOP OWNER DASHBOARD (Strictly Isolated by tenantId)
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col">
      {/* Global Google Fonts & A4 Print CSS */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap');
        
        body, * {
          font-family: 'Hind Siliguri', sans-serif;
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          html, body, #root {
            width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .print-only {
            display: block !important;
            width: 100% !important;
            min-height: 0 !important;
            height: auto !important;
            overflow: visible !important;
            background: white !important;
          }
          .min-h-screen {
            min-height: 0 !important;
          }
        }
      `}</style>

      {toast && <ToastBanner toast={toast} />}

      {/* A4 Printable View */}
      <div className="hidden print-only">
        {printData && (
          <A4PrintDocument
            shopProfile={shopProfile}
            printData={printData}
          />
        )}
      </div>

      {/* Main Shop Owner UI */}
      <div className="no-print flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="bg-slate-900 text-white shadow-md sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Shop Info & Tenant Isolation Badge */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-inner">
                <Flame className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold leading-tight text-white">
                    {shopProfile.shopName}
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1 bg-emerald-950 text-emerald-400 border border-emerald-700/60 px-2 py-0.5 rounded-full text-[11px] font-semibold">
                    <ShieldCheck className="w-3 h-3" /> ভেরিফাইড ও অনুমোদিত
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mt-0.5">
                  <span>{shopProfile.email}</span>
                  <span>•</span>
                  <span className="bg-slate-800 px-2 py-0.5 rounded text-emerald-400 font-mono">
                    Tenant ID: {shopProfile.tenantId.slice(0, 12)}...
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Actions + Logout */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('pos')}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow transition"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন বিক্রি</span>
              </button>
              <button
                onClick={() => setActiveTab('return')}
                className="bg-teal-600 hover:bg-teal-500 text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow transition"
              >
                <RotateCcw className="w-4 h-4" />
                <span>খালি ফেরত</span>
              </button>
              <button
                onClick={handleLogout}
                className="bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 border border-slate-700 transition"
                title="লগআউট করুন"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden md:inline">লগআউট</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="bg-slate-800 border-t border-slate-700 overflow-x-auto">
            <div className="max-w-7xl mx-auto px-4 flex items-center gap-1">
              {[
                { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: TrendingUp },
                { id: 'pos', label: 'সিলিন্ডার বিক্রি', icon: ShoppingCart },
                { id: 'return', label: 'খালি ফেরত ও বকেয়া জমা', icon: RotateCcw },
                { id: 'customers', label: 'কাস্টমার ও লেজার', icon: Users },
                { id: 'inventory', label: 'স্টক ও ইনভেন্টরি', icon: Package },
                { id: 'settings', label: 'দোকানের তথ্য ও ব্র্যান্ড', icon: Store }
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id || (tab.id === 'customers' && activeTab === 'ledger');
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id !== 'ledger') setSelectedCustomer(null);
                    }}
                    className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                      isActive
                        ? 'border-emerald-500 text-emerald-400 bg-slate-900/50'
                        : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-700/50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              stats={stats}
              customers={customers}
              transactions={transactions}
              onNavigate={setActiveTab}
              onSelectCustomer={(cust) => {
                setSelectedCustomer(cust);
                setActiveTab('ledger');
              }}
              onPrintInvoice={(tx) => triggerPrint('invoice', tx)}
            />
          )}

          {activeTab === 'pos' && (
            <SalesPOSView
              tenantId={shopProfile.tenantId}
              customers={customers}
              inventory={inventory}
              brands={allBrands}
              onOpenAddCustomer={() => setIsAddCustomerOpen(true)}
              showToast={showToast}
              onPrintInvoice={(tx) => triggerPrint('invoice', tx)}
            />
          )}

          {activeTab === 'return' && (
            <EmptyReturnView
              tenantId={shopProfile.tenantId}
              customers={customers}
              showToast={showToast}
              onPrintInvoice={(tx) => triggerPrint('invoice', tx)}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={customers}
              onOpenAddCustomer={() => setIsAddCustomerOpen(true)}
              onSelectCustomer={(cust) => {
                setSelectedCustomer(cust);
                setActiveTab('ledger');
              }}
            />
          )}

          {activeTab === 'ledger' && selectedCustomer && (
            <CustomerLedgerView
              customer={selectedCustomer}
              transactions={transactions.filter((t) => t.customerId === selectedCustomer.id)}
              onBack={() => setActiveTab('customers')}
              onPrintLedger={() =>
                triggerPrint('ledger', {
                  customer: selectedCustomer,
                  transactions: transactions.filter((t) => t.customerId === selectedCustomer.id)
                })
              }
              onPrintInvoice={(tx) => triggerPrint('invoice', tx)}
              onQuickAction={(targetTab) => setActiveTab(targetTab)}
              tenantId={shopProfile.tenantId}
              showToast={showToast}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryView
              tenantId={shopProfile.tenantId}
              inventory={inventory}
              brands={allBrands}
              transactions={transactions}
              customers={customers}
              suppliers={suppliers}
              purchases={purchases}
              supplierPayments={supplierPayments}
              customBrands={customBrands}
              showToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <ShopSettingsView
              shopProfile={shopProfile}
              customBrands={customBrands}
              showToast={showToast}
            />
          )}
        </main>

        {/* Footer */}
        <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
          <p>
            গ্যাস সিলিন্ডার ও খালি সিলিন্ডার ম্যানেজমেন্ট সফটওয়্যার • সম্পূর্ণ আইসোলেটেড মাল্টি-টেনান্ট আর্কিটেকচার
          </p>
        </footer>
      </div>

      {/* Add New Customer Modal */}
      {isAddCustomerOpen && (
        <AddCustomerModal
          tenantId={shopProfile.tenantId}
          onClose={() => setIsAddCustomerOpen(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// ============================================================================
// TOAST NOTIFICATION BANNER
// ============================================================================
function ToastBanner({ toast }) {
  return (
    <div
      className={`no-print fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl text-white font-medium transition-all ${
        toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'
      }`}
    >
      {toast.type === 'error' ? <AlertCircle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
      <span>{toast.message}</span>
    </div>
  );
}

// ============================================================================
// 1. EMAIL AUTHENTICATION, REGISTRATION & SANDBOX DEMO SCREEN
// ============================================================================
function AuthScreen({ showToast, onEnterDemoShop }) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Step 1: Handle Shop Owner Email Registration + Send Email Verification
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim() || !phone.trim() || !email.trim() || password.length < 6) {
      showToast('সবগুলো তথ্য সঠিকভাবে পূরণ করুন (পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে)', 'error');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Create Firebase Auth User with Email & Password
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = cred.user;

      // 2. Immediately send verification email to user's inbox
      try {
        await sendEmailVerification(user);
      } catch (emailErr) {
        console.warn('Email verification dispatch notice:', emailErr);
      }

      // 3. Save Shop Profile in shops/{uid} with status: 'unverified', emailVerified: false
      const shopDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'shops', user.uid);
      await setDoc(shopDocRef, {
        uid: user.uid,
        tenantId: user.uid,
        email: email.trim().toLowerCase(),
        role: 'shop_owner',
        status: 'unverified',
        emailVerified: false,
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        createdAt: new Date().toISOString()
      });

      showToast('রেজিস্ট্রেশন সফল! আপনার ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে।');
    } catch (err) {
      console.error('Registration error:', err);
      if (err.code === 'auth/email-already-in-use') {
        showToast('এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট খোলা হয়েছে', 'error');
      } else if (err.code === 'auth/weak-password') {
        showToast('পাসওয়ার্ডটি অন্তত ৬ অক্ষরের দিন', 'error');
      } else {
        showToast('রেজিস্ট্রেশন করতে সমস্যা হয়েছে: ' + err.message, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Email Login
  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      showToast('ইমেইল এবং পাসওয়ার্ড লিখুন', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      showToast('লগইন সফল হয়েছে!');
    } catch (err) {
      console.error('Login error:', err);
      showToast('ইমেইল বা পাসওয়ার্ড ভুল হয়েছে', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterDemoShop = () => {
    setDemoLoading(true);
    onEnterDemoShop();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center p-4">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap');
        body, * { font-family: 'Hind Siliguri', sans-serif; }
      `}</style>

      <div className="max-w-lg w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        {/* Top Banner */}
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 p-6 text-white text-center">
          <div className="w-14 h-14 bg-white/20 backdrop-blur rounded-2xl flex items-center justify-center mx-auto mb-3 shadow">
            <Flame className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold">গ্যাস সিলিন্ডার ম্যানেজার (SaaS)</h1>
          <p className="text-emerald-100 text-xs sm:text-sm mt-1">
            ইমেইল ভেরিফিকেশন গেট • সুপার এডমিন অনুমোদন • ১০০% আইসোলেটেড মাল্টি-টেনান্ট
          </p>
        </div>

        {/* Auth Mode Switch Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setAuthMode('login')}
            className={`flex-1 py-3.5 text-sm font-bold transition ${
              authMode === 'login'
                ? 'text-emerald-700 border-b-2 border-emerald-600 bg-white'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            লগইন করুন (Login)
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('register')}
            className={`flex-1 py-3.5 text-sm font-bold transition ${
              authMode === 'register'
                ? 'text-emerald-700 border-b-2 border-emerald-600 bg-white'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            নতুন দোকান রেজিস্ট্রেশন
          </button>
        </div>

        <div className="p-6 sm:p-7">
          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">ইমেইল ঠিকানা</label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="example@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">পাসওয়ার্ড</label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 rounded-xl shadow-lg transition disabled:opacity-50"
              >
                {submitting ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
                <strong>নিরাপত্তা প্রক্রিয়া:</strong> রেজিস্ট্রেশনের পর আপনার ইমেইলে একটি ভেরিফিকেশন লিংক যাবে। ইমেইল ভেরিফাই করার পরই কেবল সুপার এডমিনের কাছে অনুমোদনের আবেদন পৌঁছাবে।
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">দোকানের নাম *</label>
                  <input
                    type="text"
                    required
                    placeholder="মেসার্স মদিনা গ্যাস হাউস"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মালিকের নাম *</label>
                  <input
                    type="text"
                    required
                    placeholder="মোঃ আব্দুল করিম"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মোবাইল নম্বর *</label>
                  <input
                    type="text"
                    required
                    placeholder="০১৭XX-XXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">দোকানের ঠিকানা</label>
                  <input
                    type="text"
                    placeholder="বাজার, থানা, জেলা"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ইমেইল ঠিকানা (ভেরিফিকেশন যাবে) *</label>
                <input
                  type="email"
                  required
                  placeholder="shopowner@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-lg transition disabled:opacity-50"
              >
                {submitting ? 'ভেরিফিকেশন ইমেইল পাঠানো হচ্ছে...' : 'রেজিস্ট্রেশন করুন ও ইমেইল ভেরিফাই করুন'}
              </button>
            </form>
          )}

          {/* Sandbox Demo & Super Admin Quick Access */}
          <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-center">
              <p className="text-xs font-bold text-slate-500">ডেভেলপারের পরিচয়</p>
              <p className="text-sm font-bold text-slate-900 mt-1">Md. Abdul Momin</p>
              <a
                href="https://wa.me/8801724856204"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center mt-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Whatsapp: 01724856204
              </a>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-xs">
                  <PlayCircle className="w-4 h-4 text-emerald-600" />
                  <span>ডেমো মোড (তাৎক্ষণিক টেস্ট করুন)</span>
                </div>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  সরাসরি একটি অনুমোদিত দোকানের ড্যাশবোর্ডে প্রবেশ করে ফিচারগুলো দেখুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handleEnterDemoShop}
                disabled={demoLoading}
                className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs whitespace-nowrap shadow-sm transition"
              >
                ডেমো দোকান ওপেন করুন
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. STEP 2: EMAIL VERIFICATION GATE SCREEN
// Blocks Super Admin visibility until email is verified
// ============================================================================
function EmailVerificationScreen({ authUser, shopProfile, onLogout, showToast }) {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);

  // Calls authUser.reload() and updates Firestore to status: 'pending', emailVerified: true
  const handleCheckVerification = async () => {
    setChecking(true);
    try {
      await authUser.reload();
      const freshUser = auth.currentUser;

      if (freshUser && freshUser.emailVerified) {
        const shopDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'shops', freshUser.uid);
        await updateDoc(shopDocRef, {
          emailVerified: true,
          status: 'pending',
          verifiedAt: new Date().toISOString()
        });
        showToast('অভিনন্দন! আপনার ইমেইল ভেরিফাই হয়েছে এবং সুপার এডমিনের কাছে অনুমোদনের আবেদন পাঠানো হয়েছে।');
      } else {
        showToast('আপনার ইমেইল এখনো ভেরিফাই হয়নি। অনুগ্রহ করে ইনবক্স বা স্প্যাম ফোল্ডার চেক করে লিংকে ক্লিক করুন।', 'error');
      }
    } catch (err) {
      console.error('Verification check error:', err);
      showToast('স্ট্যাটাস যাচাই করতে সমস্যা হয়েছে', 'error');
    } finally {
      setChecking(false);
    }
  };

  // Resends Firebase verification email
  const handleResendEmail = async () => {
    setResending(true);
    try {
      await sendEmailVerification(authUser);
      showToast(`পুনরায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে: ${shopProfile.email}`);
    } catch (err) {
      console.error('Resend error:', err);
      if (err.code === 'auth/too-many-requests') {
        showToast('কিছুক্ষণ পর আবার চেষ্টা করুন (অনেকবার ইমেইল পাঠানো হয়েছে)', 'error');
      } else {
        showToast('ইমেইল পাঠাতে সমস্যা হয়েছে: ' + err.message, 'error');
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap');
        body, * { font-family: 'Hind Siliguri', sans-serif; }
      `}</style>

      <div className="max-w-lg w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden p-7 text-center">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <MailCheck className="w-9 h-9" />
        </div>

        <span className="inline-block bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold px-3 py-1 rounded-full mb-2">
          ধাপ ১ / ২ : ইমেইল ভেরিফিকেশন প্রয়োজন
        </span>

        <h2 className="text-2xl font-bold text-slate-900">
          আপনার ইমেইল ঠিকানা ভেরিফাই করুন
        </h2>

        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          আমরা <strong className="text-slate-900">{shopProfile.email}</strong> ঠিকানায় একটি ভেরিফিকেশন লিংক পাঠিয়েছি। অনুগ্রহ করে আপনার ইমেইলের <strong>Inbox</strong> অথবা <strong>Spam/Junk</strong> ফোল্ডার চেক করে লিংকটিতে ক্লিক করুন।
        </p>

        {/* Security Gate Explanation Box */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mt-5 text-left text-xs text-amber-900 space-y-1.5">
          <div className="font-bold flex items-center gap-1.5 text-amber-800">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>গুরুত্বপূর্ণ নিরাপত্তা নিয়ম:</span>
          </div>
          <p>
            যতক্ষণ না আপনি আপনার ইমেইল ভেরিফাই করছেন, ততক্ষণ সুপার এডমিনের প্যানেলে আপনার দোকানের অনুমোদনের বার্তা বা আবেদন পৌঁছাবে না। ইমেইল ভেরিফাই করার সাথে সাথেই আপনার আবেদনটি সুপার এডমিনের কাছে চলে যাবে।
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <button
            onClick={handleCheckVerification}
            disabled={checking}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'যাচাই করা হচ্ছে...' : 'ভেরিফিকেশন সম্পন্ন করেছি / স্ট্যাটাস রিফ্রেশ করুন'}</span>
          </button>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleResendEmail}
              disabled={resending}
              className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{resending ? 'পাঠানো হচ্ছে...' : 'পুনরায় ভেরিফিকেশন ইমেইল পাঠান'}</span>
            </button>

            <button
              onClick={onLogout}
              className="flex-1 bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 border border-slate-300 font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>লগআউট করুন</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. STEP 4: PENDING / SUSPENDED APPROVAL WAITING SCREEN
// ============================================================================
function ApprovalWaitingScreen({ shopProfile, onLogout, showToast, isExpired = false }) {
  const isSuspended = shopProfile.status === 'suspended';

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap');
        body, * { font-family: 'Hind Siliguri', sans-serif; }
      `}</style>

      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden text-center p-7">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 ${
            isSuspended || isExpired ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'
          }`}
        >
          {isSuspended || isExpired ? <Ban className="w-9 h-9" /> : <Clock className="w-9 h-9 animate-pulse" />}
        </div>

        {!isSuspended && !isExpired && (
          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-3 py-1 rounded-full mb-2">
            <CheckCircle2 className="w-3.5 h-3.5" /> ইমেইল ভেরিফিকেশন সম্পন্ন (ধাপ ২ / ২)
          </span>
        )}

        <h2 className="text-2xl font-bold text-slate-900">
          {isExpired
            ? 'অনুমোদনের মেয়াদ শেষ হয়ে গেছে'
            : isSuspended
            ? 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে'
            : 'সুপার এডমিন অনুমোদনের অপেক্ষায়'}
        </h2>

        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          {isExpired
            ? 'নির্ধারিত অনুমোদন তারিখ পার হয়ে গেছে। আবার লগইন করতে সুপার এডমিনের অনুমোদন ও নতুন মেয়াদ প্রয়োজন।'
            : isSuspended
            ? 'সিস্টেম অ্যাডমিনিস্ট্রেটর আপনার দোকানের অ্যাক্সেস স্থগিত (Suspended) করেছেন। পুনরায় চালু করতে কর্তৃপক্ষের সাথে যোগাযোগ করুন।'
            : 'আপনার ইমেইল ভেরিফাই হওয়ায় আবেদনটি সুপার এডমিনের প্যানেলে পৌঁছে গেছে। সুপার এডমিন অনুমোদন (Approve) দিলেই এই পেজটি স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।'}
        </p>

        {/* Registered Shop Summary Box */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 mt-5 text-left space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">দোকানের নাম:</span>
            <span className="font-bold text-slate-800">{shopProfile.shopName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">মালিকের নাম:</span>
            <span className="font-semibold text-slate-700">{shopProfile.ownerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">ইমেইল:</span>
            <span className="font-medium text-emerald-700 flex items-center gap-1">
              {shopProfile.email} <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Shop / Tenant ID:</span>
            <span className="font-mono font-bold text-xs bg-slate-200 px-2 py-0.5 rounded">
              {shopProfile.tenantId.slice(0, 14)}...
            </span>
          </div>
          <div className="flex justify-between items-center pt-1 border-t border-slate-200">
            <span className="text-slate-500">বর্তমান স্ট্যাটাস:</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                isSuspended || isExpired ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isExpired
                ? 'মেয়াদ শেষ (Expired)'
                : isSuspended
                  ? 'স্থগিত (Suspended)'
                  : 'অনুমোদনের অপেক্ষায় (Pending)'}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => showToast('স্ট্যাটাস রিফ্রেশ করা হয়েছে। অনুমোদন পেলে স্বয়ংক্রিয়ভাবে ড্যাশবোর্ড খুলবে।')}
            className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl text-sm flex items-center justify-center gap-2 transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>স্ট্যাটাস রিফ্রেশ করুন</span>
          </button>
          <button
            onClick={onLogout}
            className="flex-1 bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 border border-slate-300 font-bold py-3 rounded-xl text-sm flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>লগআউট করুন</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. SUPER ADMIN DASHBOARD (Shows all registrations and approval status)
// ============================================================================
function SuperAdminDashboard({ adminProfile, onLogout, showToast }) {
  const [verifiedShops, setVerifiedShops] = useState([]);
  const [unverifiedHiddenCount, setUnverifiedHiddenCount] = useState(0);
  const [tenantStats, setTenantStats] = useState({});
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'pending' | 'approved' | 'suspended'
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingUid, setUpdatingUid] = useState(null);
  const [approvalDates, setApprovalDates] = useState({});

  // Fetch every shop_owner registration for Super Admin review
  useEffect(() => {
    const shopsCol = collection(db, 'artifacts', appId, 'public', 'data', 'shops');
    const unsub = onSnapshot(
      shopsCol,
      (snapshot) => {
        const allShopOwners = snapshot.docs
          .map((d) => ({ uid: d.id, ...d.data() }))
          .filter((u) => u.role === 'shop_owner');

        // Keep unverified registrations visible so the admin can distinguish them
        // and track which accounts still need email verification.
        const unverified = allShopOwners.filter((u) => !u.emailVerified || u.status === 'unverified');
        setUnverifiedHiddenCount(unverified.length);

        allShopOwners.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        setVerifiedShops(allShopOwners);
      },
      (err) => console.error('Admin shops fetch error:', err)
    );

    return () => unsub();
  }, []);

  // Fetch isolated record counts per tenantId
  useEffect(() => {
    if (verifiedShops.length === 0) return;

    const loadIsolationStats = async () => {
      const statsMap = {};
      for (const shop of verifiedShops) {
        if (!shop.tenantId) continue;
        try {
          const custSnap = await getDocs(
            collection(db, 'artifacts', appId, 'public', 'data', `tenants_${shop.tenantId}_customers`)
          );
          const txSnap = await getDocs(
            collection(db, 'artifacts', appId, 'public', 'data', `tenants_${shop.tenantId}_transactions`)
          );
          statsMap[shop.tenantId] = {
            customerCount: custSnap.size,
            txCount: txSnap.size
          };
        } catch (e) {
          statsMap[shop.tenantId] = { customerCount: 0, txCount: 0 };
        }
      }
      setTenantStats(statsMap);
    };

    loadIsolationStats();
  }, [verifiedShops]);

  // Approve / Suspend Shop Owner
  const handleStatusChange = async (shopUser, newStatus) => {
    if (newStatus === 'approved' && shopUser.emailVerified !== true) {
      showToast('ইমেইল ভেরিফাই না হওয়া পর্যন্ত এই দোকান অনুমোদন করা যাবে না', 'error');
      return;
    }
    if (newStatus === 'approved') {
      const selectedDate = approvalDates[shopUser.uid] || getDefaultApprovalDate();
      const today = getTodayDateString();
      if (!selectedDate || selectedDate < today) {
        showToast('অনুমোদনের জন্য আজ বা ভবিষ্যতের একটি বৈধ তারিখ সিলেক্ট করুন', 'error');
        return;
      }
    }
    setUpdatingUid(shopUser.uid);
    try {
      const shopDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'shops', shopUser.uid);
      const updateData = {
        status: newStatus,
        statusUpdatedAt: new Date().toISOString()
      };
      if (newStatus === 'approved') {
        const selectedDate = approvalDates[shopUser.uid] || getDefaultApprovalDate();
        updateData.approvalExpiresAt = new Date(`${selectedDate}T23:59:59.999`);
        updateData.approvedAt = new Date();
      }
      await updateDoc(shopDocRef, updateData);

      const msg =
        newStatus === 'approved'
          ? `"${shopUser.shopName}" অনুমোদিত (Approved) হয়েছে!`
          : `"${shopUser.shopName}" স্থগিত (Suspended) করা হয়েছে!`;
      showToast(msg);
    } catch (err) {
      console.error('Status update error:', err);
      showToast('স্ট্যাটাস পরিবর্তন করতে সমস্যা হয়েছে', 'error');
    } finally {
      setUpdatingUid(null);
    }
  };

  // Create a Sample Email-Verified Pending Shop for instant testing
  const handleCreateSampleVerifiedShop = async () => {
    const sampleId = 'verified_shop_' + Math.random().toString(36).substring(2, 7);
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'shops', sampleId), {
        uid: sampleId,
        tenantId: sampleId,
        email: `padmagas_${sampleId.slice(-4)}@gmail.com`,
        role: 'shop_owner',
        status: 'pending',
        emailVerified: true,
        shopName: `মেসার্স পদ্মা গ্যাস এন্টারপ্রাইজ (${sampleId.slice(-3)})`,
        ownerName: 'মোঃ হাসান মাহমুদ',
        phone: '০১৭১৫-৮৮৯৯০০',
        address: 'নতুন বাজার, ময়মনসিংহ',
        createdAt: new Date().toISOString(),
        verifiedAt: new Date().toISOString()
      });
      showToast('একটি ইমেইল-ভেরিফাইড পেন্ডিং দোকান যোগ হয়েছে! এখন অনুমোদন দিয়ে দেখুন।');
    } catch (err) {
      console.error(err);
    }
  };

  const summary = useMemo(() => {
    return {
      total: verifiedShops.length,
      pending: verifiedShops.filter((u) => u.status === 'pending').length,
      approved: verifiedShops.filter((u) => u.status === 'approved').length,
      suspended: verifiedShops.filter((u) => u.status === 'suspended').length
    };
  }, [verifiedShops]);

  const filteredShops = useMemo(() => {
    return verifiedShops.filter((shop) => {
      if (filterStatus !== 'all' && shop.status !== filterStatus) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (shop.shopName || '').toLowerCase().includes(q) ||
        (shop.ownerName || '').toLowerCase().includes(q) ||
        (shop.email || '').toLowerCase().includes(q) ||
        (shop.phone || '').includes(q) ||
        (shop.tenantId || '').toLowerCase().includes(q)
      );
    });
  }, [verifiedShops, filterStatus, searchQuery]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex flex-col">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap');
        body, * { font-family: 'Hind Siliguri', sans-serif; }
      `}</style>

      {/* Super Admin Top Header */}
      <header className="bg-slate-950 text-white shadow-lg sticky top-0 z-30 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-500 text-slate-950 rounded-xl flex items-center justify-center shadow">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                <span>সুপার এডমিন কন্ট্রোল প্যানেল</span>
                <span className="bg-amber-500/20 text-amber-400 border border-amber-500/40 text-xs px-2.5 py-0.5 rounded-full">
                  Super Admin
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                রেজিস্ট্রেশনকৃত দোকানসমূহের ভেরিফিকেশন ও মাল্টি-টেনান্ট অনুমোদন ব্যবস্থাপনা
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCreateSampleVerifiedShop}
              className="bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>নমুনা ভেরিফাইড দোকান যোগ</span>
            </button>
            <button
              onClick={onLogout}
              className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow transition"
            >
              <LogOut className="w-4 h-4" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6">
        {/* Email Verification Filter & Data Isolation Banner */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow">
          <div className="flex items-start gap-3">
            <MailCheck className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-base text-emerald-400">
                সকল রেজিস্ট্রেশন তালিকা
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                ইমেইল ভেরিফাই করা ইউজারগুলো অনুমোদনের জন্য পেন্ডিং অবস্থায় থাকে। আনভেরিফাইড ইউজারকে অনুমোদন দেওয়া যাবে না।
              </p>
            </div>
          </div>
          {unverifiedHiddenCount > 0 && (
            <div className="bg-slate-950/70 border border-slate-700 px-3.5 py-2 rounded-xl text-xs text-slate-400 whitespace-nowrap">
              ইমেইল আনভেরিফাইড: <strong className="text-slate-200">{toBn(unverifiedHiddenCount)} টি</strong>
            </div>
          )}
        </div>

        {/* 4 Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">মোট রেজিস্ট্রেশন</span>
              <Building2 className="w-5 h-5 text-slate-700" />
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-2">{toBn(summary.total)} টি</div>
          </div>

          <div className="bg-white rounded-2xl p-5 border-2 border-amber-300 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-amber-800">অনুমোদনের অপেক্ষায় (Pending)</span>
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-3xl font-bold text-amber-600 mt-2">{toBn(summary.pending)} টি</div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-emerald-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-emerald-800">সক্রিয় দোকান (Approved)</span>
              <UserCheck className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-3xl font-bold text-emerald-600 mt-2">{toBn(summary.approved)} টি</div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-red-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-red-800">স্থগিত দোকান (Suspended)</span>
              <Ban className="w-5 h-5 text-red-600" />
            </div>
            <div className="text-3xl font-bold text-red-600 mt-2">{toBn(summary.suspended)} টি</div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="দোকানের নাম, মালিক, ইমেইল, মোবাইল বা Tenant ID দিয়ে খুঁজুন..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `সকল রেজিস্ট্রেশন (${toBn(summary.total)})` },
              { id: 'pending', label: `পেন্ডিং (${toBn(summary.pending)})` },
              { id: 'approved', label: `অনুমোদিত (${toBn(summary.approved)})` },
              { id: 'suspended', label: `স্থগিত (${toBn(summary.suspended)})` }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterStatus(f.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  filterStatus === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Registered Shops Management Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">দোকানের তথ্য ও Tenant ID</th>
                  <th className="py-3.5 px-4">মালিক ও ভেরিফাইড ইমেইল</th>
                  <th className="py-3.5 px-4 text-center">আইসোলেটেড ডেটা</th>
                  <th className="py-3.5 px-4 text-center">অনুমোদন স্ট্যাটাস</th>
                  <th className="py-3.5 px-4 text-right">অ্যাকশন (পারমিশন)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShops.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-slate-400">
                      কোনো রেজিস্ট্র্ড দোকান পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  filteredShops.map((shop) => {
                    const tStat = tenantStats[shop.tenantId] || { customerCount: 0, txCount: 0 };
                    return (
                      <tr key={shop.uid} className="hover:bg-slate-50/80">
                        <td className="py-4 px-4">
                          <div className="font-bold text-slate-900 text-base">{shop.shopName}</div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-mono text-xs bg-slate-100 border border-slate-300 px-2 py-0.5 rounded text-slate-700">
                              {(shop.tenantId || shop.uid || '-').slice(0, 14)}...
                            </span>
                            <span className="text-xs text-slate-400">{formatDate(shop.createdAt)}</span>
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-semibold text-slate-800">{shop.ownerName}</div>
                          <div className={`text-xs font-medium flex items-center gap-1 ${
                            shop.emailVerified === true ? 'text-emerald-700' : 'text-slate-500'
                          }`}>
                            {shop.emailVerified === true
                              ? <CheckCircle2 className="w-3.5 h-3.5" />
                              : <Mail className="w-3.5 h-3.5" />}
                            {shop.email}
                          </div>
                          <div className="text-xs text-slate-500">{shop.phone}</div>
                        </td>
                        <td className="py-4 px-4 text-center">
                          <div className="inline-flex flex-col items-center bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
                            <span className="font-semibold text-slate-700">
                              কাস্টমার: {toBn(tStat.customerCount)} জন
                            </span>
                            <span className="text-slate-500">
                              লেনদেন: {toBn(tStat.txCount)} টি
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-4 text-center">
                          {shop.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত (Approved)
                            </span>
                          )}
                          {shop.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-bold">
                              <Clock className="w-3.5 h-3.5" /> পেন্ডিং (Pending)
                            </span>
                          )}
                          {shop.status === 'suspended' && (
                            <span className="inline-flex items-center gap-1 bg-red-100 text-red-800 px-3 py-1 rounded-full text-xs font-bold">
                              <Ban className="w-3.5 h-3.5" /> স্থগিত (Suspended)
                            </span>
                          )}
                          {(!shop.status || shop.status === 'unverified') && (
                            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-3 py-1 rounded-full text-xs font-bold">
                              <Mail className="w-3.5 h-3.5" /> ইমেইল আনভেরিফাইড
                            </span>
                          )}
                          {shop.status === 'approved' && shop.approvalExpiresAt && (
                            <div className={`text-xs mt-2 font-semibold ${
                              isApprovalExpired(shop) ? 'text-red-700' : 'text-slate-600'
                            }`}>
                              {isApprovalExpired(shop) ? 'মেয়াদ শেষ: ' : 'মেয়াদ: '}
                              {formatApprovalExpiryDate(shop)}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-4 text-right">
                          <div className="inline-flex flex-col sm:flex-row items-end sm:items-center justify-end gap-2">
                            {shop.status !== 'approved' && (
                              <>
                                {shop.emailVerified === true && (
                                  <input
                                    type="date"
                                    aria-label="অনুমোদনের শেষ তারিখ"
                                    min={getTodayDateString()}
                                    value={approvalDates[shop.uid] || getApprovalExpiryInputValue(shop)}
                                    onChange={(e) => setApprovalDates((current) => ({
                                      ...current,
                                      [shop.uid]: e.target.value
                                    }))}
                                    className="border border-slate-300 rounded-xl px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                                  />
                                )}
                                <button
                                  disabled={updatingUid === shop.uid || shop.emailVerified !== true}
                                  onClick={() => handleStatusChange(shop, 'approved')}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow transition disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {shop.emailVerified !== true
                                    ? 'ইমেইল ভেরিফিকেশন বাকি'
                                    : shop.status === 'suspended'
                                      ? 'পুনরায় সক্রিয় করুন'
                                      : 'অনুমোদন দিন (Approve)'}
                                </button>
                              </>
                            )}
                            {shop.status === 'approved' && (
                              <button
                                disabled={updatingUid === shop.uid}
                                onClick={() => handleStatusChange(shop, 'suspended')}
                                className="bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 px-3.5 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50"
                              >
                                স্থগিত করুন (Suspend)
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

// ============================================================================
// 5. SHOP OWNER DASHBOARD VIEW (Tenant-Scoped)
// ============================================================================
function DashboardView({
  stats,
  customers,
  transactions,
  onNavigate,
  onSelectCustomer,
  onPrintInvoice
}) {
  const topEmptyDebtors = useMemo(() => {
    return [...customers]
      .filter((c) => (Number(c.emptyDue) || 0) > 0)
      .sort((a, b) => (Number(b.emptyDue) || 0) - (Number(a.emptyDue) || 0))
      .slice(0, 5);
  }, [customers]);

  return (
    <div className="space-y-6">
      {customers.length === 0 && transactions.length === 0 && (
        <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-800">আপনার দোকানের খাতা এখনো ফাঁকা!</h3>
            <p className="text-sm text-slate-600 mt-0.5">
              নতুন কাস্টমার যোগ করে বিক্রি শুরু করুন।
            </p>
          </div>
        </div>
      )}

      {/* 4 Key KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border-2 border-red-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">মোট বাকি খালি সিলিন্ডার</span>
            <div className="w-10 h-10 bg-red-100 text-red-600 rounded-xl flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-red-600">{toBn(stats.totalEmptyDue)} টি</span>
            <span className="text-xs font-medium text-red-500 bg-red-50 px-2 py-0.5 rounded-full">
              কাস্টমারের কাছে বাকি
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {toBn(customers.filter((c) => (c.emptyDue || 0) > 0).length)} জন কাস্টমার খালি সিলিন্ডার ফেরত দেননি
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">মোট বকেয়া টাকা</span>
            <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-amber-600">{formatCurrency(stats.totalDueAmount)}</span>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            সর্বমোট {toBn(stats.totalCustomers)} জন নিবন্ধিত কাস্টমার
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">আজকের মোট বিক্রি</span>
            <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-800">{formatCurrency(stats.todaySalesAmount)}</span>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            আজ গ্যাসভর্তি সিলিন্ডার বিক্রি: <strong>{toBn(stats.todayCylindersSold)} টি</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-600">আজকের খালি সিলিন্ডার ফেরত</span>
            <div className="w-10 h-10 bg-teal-100 text-teal-600 rounded-xl flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-teal-600">{toBn(stats.todayEmptyReturned)} টি</span>
            <span className="text-xs font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
              জমা হয়েছে
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-2">বিক্রি ও বকেয়া ফেরতসহ মোট প্রাপ্তি</p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 bg-red-50/70 border-b border-red-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600" />
              <h2 className="font-bold text-slate-800">খালি সিলিন্ডার বাকি তালিকা</h2>
            </div>
            <button
              onClick={() => onNavigate('customers')}
              className="text-xs font-semibold text-red-600 hover:underline"
            >
              সব দেখুন
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {topEmptyDebtors.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">
                কোনো কাস্টমারের কাছে খালি সিলিন্ডার বাকি নেই!
              </div>
            ) : (
              topEmptyDebtors.map((cust) => (
                <div
                  key={cust.id}
                  onClick={() => onSelectCustomer(cust)}
                  className="p-4 hover:bg-slate-50 cursor-pointer flex items-center justify-between transition"
                >
                  <div>
                    <h4 className="font-bold text-slate-800">{cust.name}</h4>
                    <p className="text-xs text-slate-500">{cust.phone}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block bg-red-100 text-red-700 font-bold text-xs px-2.5 py-1 rounded-full">
                      খালি বাকি: {toBn(cust.emptyDue)} টি
                    </span>
                    {Number(cust.dueAmount) > 0 && (
                      <p className="text-xs text-amber-600 font-semibold mt-1">
                        টাকা বাকি: {formatCurrency(cust.dueAmount)}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-800">সাম্প্রতিক লেনদেনসমূহ</h2>
            <button
              onClick={() => onNavigate('pos')}
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              + নতুন এন্ট্রি করুন
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">তারিখ ও কাস্টমার</th>
                  <th className="py-3 px-4">বিবরণ</th>
                  <th className="py-3 px-4 text-center">খালি সিলিন্ডার</th>
                  <th className="py-3 px-4 text-right">টাকার হিসাব</th>
                  <th className="py-3 px-4 text-center">মেমো</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-slate-400">
                      এখনো কোনো লেনদেন রেকর্ড করা হয়নি।
                    </td>
                  </tr>
                ) : (
                  transactions.slice(0, 8).map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{tx.customerName}</div>
                        <div className="text-xs text-slate-400">{formatDate(tx.createdAt)}</div>
                      </td>
                      <td className="py-3 px-4">
                        {tx.type === 'SALE' ? (
                          <div>
                            <span className="inline-block bg-emerald-100 text-emerald-800 text-xs font-semibold px-2 py-0.5 rounded">
                              বিক্রি: {toBn(tx.qtySold)} টি
                            </span>
                            <div className="text-xs text-slate-500 mt-0.5">{tx.brand}</div>
                          </div>
                        ) : (
                          <span className="inline-block bg-teal-100 text-teal-800 text-xs font-semibold px-2 py-0.5 rounded">
                            খালি ফেরত / বকেয়া জমা
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {tx.type === 'SALE' ? (
                          <div className="text-xs">
                            <span className="text-emerald-600 font-semibold">ফেরত: {toBn(tx.emptyReturned)}</span>
                            {tx.emptyChange > 0 && (
                              <div className="text-red-600 font-bold">বাকি: +{toBn(tx.emptyChange)} টি</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-teal-700 font-bold text-xs">
                            ফেরত: {toBn(tx.emptyReturned)} টি
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {tx.type === 'SALE' ? (
                          <div>
                            <div className="font-bold text-slate-800">{formatCurrency(tx.totalAmount)}</div>
                            <div className="text-xs text-emerald-600">জমা: {formatCurrency(tx.paidAmount)}</div>
                          </div>
                        ) : (
                          <div className="font-bold text-emerald-600">
                            জমা: {formatCurrency(tx.paidAmount)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => onPrintInvoice(tx)}
                          className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                          title="A4 মেমো প্রিন্ট করুন"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. SALES POS VIEW (Tenant-Scoped)
// ============================================================================
function SalesPOSView({ tenantId, customers, inventory, brands, onOpenAddCustomer, showToast, onPrintInvoice }) {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerType, setCustomerType] = useState('retail');
  const [brand, setBrand] = useState(brands[0] || DEFAULT_BRANDS[0]);
  const [qtySold, setQtySold] = useState(1);
  const [unitPrice, setUnitPrice] = useState(1450);
  const [emptyReturned, setEmptyReturned] = useState(1);
  const [paidAmount, setPaidAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saleItems, setSaleItems] = useState([]);
  const [isNewCylinderSale, setIsNewCylinderSale] = useState(false);
  const [cylinderPrice, setCylinderPrice] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId]
  );

  useEffect(() => {
    const inventoryItem = inventory.find((item) => item.brand === brand);
    if (!inventoryItem) return;
    const selectedPrice =
      customerType === 'wholesale'
        ? Number(inventoryItem.dealerSalePrice || inventoryItem.wholesalePrice)
        : Number(inventoryItem.retailPrice);
    if (selectedPrice > 0) setUnitPrice(selectedPrice);
  }, [brand, customerType, inventory]);

  const cartTotalAmount = saleItems.reduce(
    (sum, item) => sum + ((Number(item.qty) || 0) * (Number(item.unitPrice) || 0)),
    0
  );
  const totalAmount = isNewCylinderSale
    ? (Number(qtySold) || 0) * ((Number(unitPrice) || 0) + (Number(cylinderPrice) || 0))
    : (saleItems.length ? cartTotalAmount : (Number(qtySold) || 0) * (Number(unitPrice) || 0));
  const numericPaid = paidAmount === '' ? totalAmount : Number(paidAmount) || 0;
  const dueChange = totalAmount - numericPaid;
  const emptyChange = (Number(qtySold) || 0) - (Number(emptyReturned) || 0);

  const handleQtyChange = (val) => {
    const num = Math.max(1, Number(val) || 1);
    setQtySold(num);
    setEmptyReturned(num);
    if (paidAmount !== '') {
      setPaidAmount(num * (Number(unitPrice) || 0));
    }
  };

  const handleSaleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) {
      showToast('অনুগ্রহ করে একজন কাস্টমার নির্বাচন করুন', 'error');
      return;
    }
    if (isNewCylinderSale && (!Number.isFinite(Number(cylinderPrice)) || Number(cylinderPrice) <= 0)) {
      showToast('সিলিন্ডারসহ বিক্রির ক্ষেত্রে সিলিন্ডারের দাম লিখুন', 'error');
      return;
    }
    const soldItems = isNewCylinderSale
      ? [{ brand, qty: Number(qtySold), unitPrice: (Number(unitPrice) || 0) + (Number(cylinderPrice) || 0), gasPrice: Number(unitPrice) || 0, cylinderPrice: Number(cylinderPrice) || 0 }]
      : (saleItems.length ? saleItems : [{ brand, qty: Number(qtySold), unitPrice: Number(unitPrice) }]);
    if (soldItems.some((item) => !Number.isInteger(item.qty) || item.qty < 1 || !Number.isFinite(item.unitPrice) || item.unitPrice <= 0)) {
      showToast('বিক্রয়ের পণ্য, সংখ্যা বা মূল্য সঠিক নয়', 'error');
      return;
    }
    const paid = paidAmount === '' ? totalAmount : Number(paidAmount);
    const returnedEmpty = isNewCylinderSale ? 0 : Number(emptyReturned);
    const totalQty = soldItems.reduce((sum, item) => sum + item.qty, 0);
    if (!Number.isInteger(returnedEmpty) || returnedEmpty < 0 || returnedEmpty > totalQty) {
      showToast('ফেরতকৃত খালি সিলিন্ডার বিক্রির সংখ্যার সমান বা কম হতে হবে', 'error');
      return;
    }
    if (!Number.isFinite(paid) || paid < 0 || paid > totalAmount) {
      showToast('পরিশোধের পরিমাণ মোট বিক্রয়মূল্যের মধ্যে লিখুন', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const createdAt = new Date().toISOString();
      const txCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_transactions`);
      const custRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_customers`, selectedCustomer.id);
      const emptyStockRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, 'empty_stock');
      const docRef = doc(txCol);

      await runTransaction(db, async (transaction) => {
        const refs = soldItems.map((item) => {
          const inv = inventory.find((entry) => entry.brand === item.brand);
          return inv
            ? doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, inv.id)
            : null;
        });
        if (refs.some((ref) => !ref)) throw new Error('stock');

        const [customerSnap, emptyStockSnap, ...stockSnaps] = await Promise.all([
          transaction.get(custRef),
          transaction.get(emptyStockRef),
          ...refs.map((ref) => transaction.get(ref))
        ]);
        for (let i = 0; i < soldItems.length; i++) {
          const available = Number(stockSnaps[i].data()?.fullStock) || 0;
          if (available < soldItems[i].qty) throw new Error('stock');
        }

        const prevDue = Number(customerSnap.data()?.dueAmount) || 0;
        const prevEmptyDue = Number(customerSnap.data()?.emptyDue) || 0;
        const totalDueChange = totalAmount - paid;
        const totalEmptyChange = isNewCylinderSale ? 0 : totalQty - returnedEmpty;
        const newDueBalance = prevDue + totalDueChange;
        const newEmptyBalance = prevEmptyDue + totalEmptyChange;
        let paidRemaining = paid;
        let emptyRemaining = returnedEmpty;

        for (let i = 0; i < soldItems.length; i++) {
          const item = soldItems[i];
          const itemAmount = item.qty * item.unitPrice;
          const itemPaid = i === soldItems.length - 1 ? paidRemaining : Math.min(paidRemaining, itemAmount);
          paidRemaining -= itemPaid;
          const itemEmptyReturned = isNewCylinderSale ? 0 : Math.min(emptyRemaining, item.qty);
          emptyRemaining -= itemEmptyReturned;

          transaction.update(refs[i], {
            fullStock: (Number(stockSnaps[i].data()?.fullStock) || 0) - item.qty,
            updatedAt: createdAt
          });
          transaction.set(doc(txCol), {
            tenantId,
            type: 'SALE',
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            customerPhone: selectedCustomer.phone || '',
            customerAddress: selectedCustomer.address || '',
            customerType,
            brand: item.brand,
            qtySold: item.qty,
            unitPrice: item.unitPrice,
            totalAmount: itemAmount,
            paidAmount: itemPaid,
            dueChange: itemAmount - itemPaid,
            emptyReturned: itemEmptyReturned,
            emptyChange: item.qty - itemEmptyReturned,
            stoveSale: isNewCylinderSale,
            gasPrice: item.gasPrice || 0,
            cylinderPrice: item.cylinderPrice || 0,
            note: note.trim(),
            balanceAfterDue: newDueBalance,
            balanceAfterEmpty: newEmptyBalance,
            createdAt
          });
        }

        const currentEmpty = Number(emptyStockSnap.data()?.emptyStock) || 0;
        transaction.set(emptyStockRef, {
          brand: 'খালি সিলিন্ডার',
          emptyStock: currentEmpty + returnedEmpty,
          updatedAt: createdAt
        }, { merge: true });
        transaction.update(custRef, {
          dueAmount: newDueBalance,
          emptyDue: newEmptyBalance,
          lastTransactionAt: createdAt
        });
      });

      const printedDueChange = totalAmount - paid;
      const printedEmptyChange = isNewCylinderSale ? 0 : totalQty - returnedEmpty;
      showToast('সিলিন্ডার বিক্রি সফলভাবে সংরক্ষিত হয়েছে!');
      setQtySold(1);
      setEmptyReturned(1);
      setPaidAmount('');
      setNote('');
      setSaleItems([]);
      setIsNewCylinderSale(false);
      setCylinderPrice('');

      onPrintInvoice({
        id: docRef.id,
        tenantId,
        type: 'SALE',
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone || '',
        customerAddress: selectedCustomer.address || '',
        customerType,
        brand: soldItems.map((item) => item.brand).join(', '),
        qtySold: totalQty,
        unitPrice: totalAmount / Math.max(1, totalQty),
        totalAmount,
        paidAmount: paid,
        dueChange: printedDueChange,
        emptyReturned: returnedEmpty,
        emptyChange: printedEmptyChange,
        stoveSale: isNewCylinderSale,
        note: note.trim(),
        createdAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Sale error:', err);
      showToast(err.message === 'stock' ? 'পর্যাপ্ত গ্যাসভর্তি সিলিন্ডার স্টক নেই' : 'বিক্রি সংরক্ষণ করতে সমস্যা হয়েছে', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">গ্যাস সিলিন্ডার বিক্রি (POS এন্ট্রি)</h2>
              <p className="text-xs text-slate-300">বিক্রি ও সাথে সাথে খালি সিলিন্ডার ফেরতের হিসাব লিখুন</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAddCustomer}
            className="bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কাস্টমার</span>
          </button>
        </div>

        <form onSubmit={handleSaleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">কাস্টমার নির্বাচন করুন *</label>
              <select
                required
                value={selectedCustomerId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedCustomerId(nextId);
                  const nextCustomer = customers.find((customer) => customer.id === nextId);
                  if (nextCustomer?.customerType) setCustomerType(nextCustomer.customerType);
                }}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
              >
                <option value="">-- কাস্টমার বাছাই করুন --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) — খালি বাকি: {toBn(c.emptyDue || 0)} টি
                  </option>
                ))}
              </select>
            </div>

            {selectedCustomer ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">পূর্বের বকেয়া হিসাব:</div>
                  <div className="font-bold text-slate-800">{selectedCustomer.name}</div>
                </div>
                <div className="text-right space-y-1">
                  <div className="text-xs font-bold text-red-600 bg-red-100 px-2.5 py-0.5 rounded-full">
                    পূর্বের খালি বাকি: {toBn(selectedCustomer.emptyDue || 0)} টি
                  </div>
                  <div className="text-xs font-bold text-amber-700">
                    পূর্বের টাকা বাকি: {formatCurrency(selectedCustomer.dueAmount || 0)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-center text-xs text-slate-400">
                কাস্টমার নির্বাচন করলে তার পূর্বের খালি সিলিন্ডার ও বকেয়া দেখা যাবে
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-800">ক্রেতার ধরন</div>
              <div className="text-xs text-slate-500">পাইকারী বা খুচরা অনুযায়ী বিক্রয়মূল্য বসবে</div>
            </div>
            <select
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value)}
              className="px-4 py-2.5 border border-slate-300 rounded-xl bg-white text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="retail">খুচরা ক্রেতা</option>
              <option value="wholesale">পাইকারী ক্রেতা</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">সিলিন্ডারের ব্র্যান্ড / ধরন</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {brands.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">বিক্রির সংখ্যা (গ্যাসভর্তি) *</label>
              <input
                type="number"
                min="1"
                required
                value={qtySold}
                onChange={(e) => handleQtyChange(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-bold text-lg text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">প্রতি সিলিন্ডারের দাম / গ্যাসের দাম (৳) *</label>
              <input
                type="number"
                min="1"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-bold text-lg text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isNewCylinderSale}
                  onChange={(e) => {
                    setIsNewCylinderSale(e.target.checked);
                    setEmptyReturned(0);
                    setSaleItems([]);
                    if (!e.target.checked) setCylinderPrice('');
                  }}
                  className="w-4 h-4 accent-emerald-600"
                />
                সিলিন্ডারসহ
              </label>
              {isNewCylinderSale ? (
                <div className="mt-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">সিলিন্ডারের দাম (৳) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={cylinderPrice}
                    onChange={(e) => setCylinderPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-blue-300 rounded-lg font-bold"
                  />
                  <div className="mt-2 text-xs font-bold text-emerald-700">
                    মোট প্রতি সিলিন্ডার: {formatCurrency((Number(unitPrice) || 0) + (Number(cylinderPrice) || 0))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 mt-2">চেক করলে সিলিন্ডার দাম যোগ হবে</p>
              )}
            </div>
          </div>

          {!isNewCylinderSale && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  const qty = Number(qtySold);
                  if (!Number.isInteger(qty) || qty < 1) {
                    showToast('সঠিক বিক্রয়ের সংখ্যা লিখুন', 'error');
                    return;
                  }
                  setSaleItems((items) => {
                    const existing = items.find((item) => item.brand === brand);
                    if (existing) {
                      return items.map((item) =>
                        item.brand === brand
                          ? { ...item, qty: item.qty + qty, unitPrice: Number(unitPrice) }
                          : item
                      );
                    }
                    return [...items, { brand, qty, unitPrice: Number(unitPrice) }];
                  });
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
              >
                একাধিক পণ্য হলে কার্টে যোগ করুন
              </button>

              {saleItems.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                  {saleItems.map((item) => (
                    <div key={item.brand} className="flex items-center justify-between gap-3 bg-white border rounded-lg px-3 py-2">
                      <div>
                        <div className="text-sm font-bold">{item.brand}</div>
                        <div className="text-xs text-slate-500">{toBn(item.qty)} টি × {formatCurrency(item.unitPrice)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSaleItems((items) => items.filter((entry) => entry.brand !== item.brand))}
                        className="text-red-600 text-xs font-bold"
                      >
                        সরান
                      </button>
                    </div>
                  ))}
                  <div className="text-right font-bold text-emerald-700">কার্টের মোট: {formatCurrency(cartTotalAmount)}</div>
                </div>
              )}
            </div>
          )}

          {!isNewCylinderSale && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-emerald-50/50 border border-emerald-200 rounded-2xl p-5">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <label className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-emerald-600" />
                <span>কাস্টমার এখন কয়টি খালি সিলিন্ডার দিলো?</span>
              </label>
              <input
                type="number"
                min="0"
                value={emptyReturned}
                onChange={(e) => setEmptyReturned(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 border-2 border-emerald-500 rounded-xl font-bold text-xl text-emerald-700 focus:outline-none"
              />

              {emptyChange > 0 ? (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between">
                  <span>এই বিক্রিতে খালি সিলিন্ডার বাকি থাকছে:</span>
                  <span className="text-sm bg-red-600 text-white px-2 py-0.5 rounded">
                    +{toBn(emptyChange)} টি
                  </span>
                </div>
              ) : emptyChange < 0 ? (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 rounded-lg text-xs font-bold">
                  পূর্বের {toBn(Math.abs(emptyChange))} টি বকেয়া খালি সিলিন্ডারও ফেরত পাওয়া গেলো!
                </div>
              ) : (
                <div className="bg-slate-100 text-slate-600 px-3 py-2 rounded-lg text-xs font-medium">
                  সমান সংখ্যক খালি সিলিন্ডার ফেরত পাওয়া গেছে।
                </div>
              )}
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-600">মোট বিল:</span>
                <span className="text-xl font-bold text-slate-900">{formatCurrency(totalAmount)}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  নগদ জমা (৳) — ফাঁকা রাখলে পুরো টাকা জমা ধরবে
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder={totalAmount.toString()}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full px-3.5 py-2 border-2 border-teal-500 rounded-xl font-bold text-lg text-teal-700 focus:outline-none"
                />
              </div>

              {dueChange > 0 ? (
                <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between">
                  <span>নতুন টাকা বকেয়া থাকছে:</span>
                  <span className="text-sm">{formatCurrency(dueChange)}</span>
                </div>
              ) : dueChange < 0 ? (
                <div className="bg-emerald-50 text-emerald-700 px-3 py-2 rounded-lg text-xs font-bold">
                  পূর্বের বকেয়া থেকে {formatCurrency(Math.abs(dueChange))} সমন্বয় হবে।
                </div>
              ) : (
                <div className="bg-emerald-50 text-emerald-700 px-3 py-2 rounded-lg text-xs font-bold">
                  সম্পূর্ণ বিল নগদ পরিশোধিত।
                </div>
              )}
            </div>
          </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">মন্তব্য / নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              placeholder="যেমন: ড্রাইভার রফিকের মাধ্যমে পাঠানো হলো / খালি সিলিন্ডার শুক্রবার দিবে"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-8 py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Printer className="w-5 h-5" />
              <span>{submitting ? 'সংরক্ষণ হচ্ছে...' : 'বিক্রি সেভ করুন ও মেমো প্রিন্ট করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 7. EMPTY CYLINDER RETURN & DUE PAYMENT VIEW (Tenant-Scoped)
// ============================================================================
function EmptyReturnView({ tenantId, customers, showToast, onPrintInvoice }) {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [emptyReturned, setEmptyReturned] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId]
  );

  const sortedCustomers = useMemo(() => {
    return [...customers].sort((a, b) => {
      const aScore = (a.emptyDue || 0) * 1000 + (a.dueAmount || 0);
      const bScore = (b.emptyDue || 0) * 1000 + (b.dueAmount || 0);
      return bScore - aScore;
    });
  }, [customers]);

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCustomer) {
      showToast('কাস্টমার নির্বাচন করুন', 'error');
      return;
    }
    if (Number(emptyReturned) <= 0 && Number(paidAmount) <= 0) {
      showToast('ফেরতকৃত খালি সিলিন্ডার অথবা জমার টাকার পরিমাণ লিখুন', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const prevDue = Number(selectedCustomer.dueAmount) || 0;
      const prevEmptyDue = Number(selectedCustomer.emptyDue) || 0;
      const paidAmountValue = Number(paidAmount) || 0;
      const returnedEmptyValue = Number(emptyReturned) || 0;
      if (!Number.isInteger(returnedEmptyValue) || returnedEmptyValue < 0 || returnedEmptyValue > prevEmptyDue) {
        showToast('ফেরতকৃত খালি সিলিন্ডার বর্তমান বকেয়ার বেশি হতে পারবে না', 'error');
        setSubmitting(false);
        return;
      }
      if (!Number.isFinite(paidAmountValue) || paidAmountValue < 0 || paidAmountValue > prevDue) {
        showToast('জমার টাকা বর্তমান বকেয়ার মধ্যে লিখুন', 'error');
        setSubmitting(false);
        return;
      }

      const newDueBalance = Math.max(0, prevDue - paidAmountValue);
      const newEmptyBalance = Math.max(0, prevEmptyDue - returnedEmptyValue);

      const txData = {
        tenantId,
        type: 'RETURN',
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone || '',
        customerAddress: selectedCustomer.address || '',
        emptyReturned: Number(emptyReturned) || 0,
        emptyChange: -(Number(emptyReturned) || 0),
        paidAmount: Number(paidAmount) || 0,
        dueChange: -(Number(paidAmount) || 0),
        balanceAfterDue: newDueBalance,
        balanceAfterEmpty: newEmptyBalance,
        note: note.trim() || 'বকেয়া খালি সিলিন্ডার ও টাকা জমা',
        createdAt: new Date().toISOString()
      };

      const txCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_transactions`);
      const docRef = doc(txCol);
      const custRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_customers`, selectedCustomer.id);
      const emptyStockRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, 'empty_stock');

      await runTransaction(db, async (transaction) => {
        const customerSnap = await transaction.get(custRef);
        const liveCustomer = customerSnap.data() || {};
        const livePrevDue = Number(liveCustomer.dueAmount) || 0;
        const livePrevEmptyDue = Number(liveCustomer.emptyDue) || 0;
        if (paidAmountValue > livePrevDue) throw new Error('payment_exceeds_due');
        if (returnedEmptyValue > livePrevEmptyDue) throw new Error('return_exceeds_empty_due');
        const liveNewDueBalance = livePrevDue - paidAmountValue;
        const liveNewEmptyBalance = livePrevEmptyDue - returnedEmptyValue;
        const emptyStockSnap = await transaction.get(emptyStockRef);
        const currentEmpty = Number(emptyStockSnap.data()?.emptyStock) || 0;
        transaction.set(emptyStockRef, {
          brand: 'খালি সিলিন্ডার',
          emptyStock: currentEmpty + Number(emptyReturned),
          updatedAt: new Date().toISOString()
        }, { merge: true });
        transaction.set(docRef, {
          ...txData,
          balanceAfterDue: liveNewDueBalance,
          balanceAfterEmpty: liveNewEmptyBalance
        });
        transaction.update(custRef, {
          dueAmount: liveNewDueBalance,
          emptyDue: liveNewEmptyBalance,
          lastTransactionAt: new Date().toISOString()
        });
      });

      showToast('খালি সিলিন্ডার ও বকেয়া জমা সফলভাবে আপডেট হয়েছে!');
      setEmptyReturned(0);
      setPaidAmount(0);
      setNote('');

      onPrintInvoice({ id: docRef.id, ...txData });
    } catch (err) {
      console.error('Return error:', err);
      showToast(
        err.message === 'payment_exceeds_due'
          ? 'জমার টাকা বর্তমান বকেয়ার বেশি হতে পারবে না'
          : err.message === 'return_exceeds_empty_due'
            ? 'ফেরতের সংখ্যা বর্তমান খালি সিলিন্ডার বকেয়ারের বেশি হতে পারবে না'
            : 'তথ্য সংরক্ষণ করতে সমস্যা হয়েছে',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-teal-700 text-white p-5 flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">খালি সিলিন্ডার ফেরত গ্রহণ ও বকেয়া টাকা জমা</h2>
            <p className="text-xs text-teal-100">কাস্টমার পরে এসে খালি সিলিন্ডার ফেরত দিলে বা বাকি টাকা দিলে এখানে এন্ট্রি করুন</p>
          </div>
        </div>

        <form onSubmit={handleReturnSubmit} className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">কাস্টমার নির্বাচন করুন *</label>
            <select
              required
              value={selectedCustomerId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedCustomerId(id);
                const c = customers.find((item) => item.id === id);
                if (c) {
                  setEmptyReturned(c.emptyDue || 0);
                  setPaidAmount(0);
                }
              }}
              className="w-full px-3.5 py-3 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-teal-500 outline-none font-medium"
            >
              <option value="">-- কাস্টমার বাছাই করুন --</option>
              {sortedCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} — খালি বাকি: {toBn(c.emptyDue || 0)} টি | টাকা বাকি: {formatCurrency(c.dueAmount || 0)}
                </option>
              ))}
            </select>
          </div>

          {selectedCustomer && (
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="border-r border-slate-200 pr-4">
                <span className="text-xs text-slate-500">বর্তমান পাওনা খালি সিলিন্ডার</span>
                <div className="text-2xl font-bold text-red-600 mt-0.5">
                  {toBn(selectedCustomer.emptyDue || 0)} টি
                </div>
              </div>
              <div className="pl-2">
                <span className="text-xs text-slate-500">বর্তমান বকেয়া টাকা</span>
                <div className="text-2xl font-bold text-amber-600 mt-0.5">
                  {formatCurrency(selectedCustomer.dueAmount || 0)}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="bg-emerald-50/70 border border-emerald-200 p-4 rounded-xl">
              <label className="block text-sm font-bold text-emerald-900 mb-1.5">
                ফেরত পাওয়া খালি সিলিন্ডার (সংখ্যা)
              </label>
              <input
                type="number"
                min="0"
                value={emptyReturned}
                onChange={(e) => setEmptyReturned(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 border-2 border-emerald-500 rounded-xl font-bold text-xl text-emerald-800 bg-white outline-none"
              />
              {selectedCustomer && (
                <p className="text-xs text-emerald-700 mt-2 font-medium">
                  ফেরতের পর খালি বাকি থাকবে: <strong>{toBn(Math.max(0, (selectedCustomer.emptyDue || 0) - emptyReturned))} টি</strong>
                </p>
              )}
            </div>

            <div className="bg-teal-50/70 border border-teal-200 p-4 rounded-xl">
              <label className="block text-sm font-bold text-teal-900 mb-1.5">
                বকেয়া টাকা জমা (৳)
              </label>
              <input
                type="number"
                min="0"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 border-2 border-teal-500 rounded-xl font-bold text-xl text-teal-800 bg-white outline-none"
              />
              {selectedCustomer && (
                <p className="text-xs text-teal-700 mt-2 font-medium">
                  জমার পর টাকা বাকি থাকবে: <strong>{formatCurrency(Math.max(0, (selectedCustomer.dueAmount || 0) - paidAmount))}</strong>
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">মন্তব্য / নোট (ঐচ্ছিক)</label>
            <input
              type="text"
              placeholder="যেমন: ভ্যানচালক করিম খালি সিলিন্ডারগুলো দোকানে পৌঁছে দিয়েছে"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{submitting ? 'সংরক্ষণ হচ্ছে...' : 'জমা নিশ্চিত করুন ও রসিদ প্রিন্ট করুন'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 8. CUSTOMERS LIST VIEW (Tenant-Scoped)
// ============================================================================
function CustomersView({ customers, onOpenAddCustomer, onSelectCustomer }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const matchesSearch =
        (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.phone || '').includes(searchQuery) ||
        (c.address || '').toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (filterType === 'empty_due') return (Number(c.emptyDue) || 0) > 0;
      if (filterType === 'money_due') return (Number(c.dueAmount) || 0) > 0;
      return true;
    });
  }, [customers, searchQuery, filterType]);

  return (
    <div className="space-y-5">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="কাস্টমারের নাম, মোবাইল নম্বর বা ঠিকানা দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
              filterType === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            সকল ({toBn(customers.length)})
          </button>
          <button
            onClick={() => setFilterType('empty_due')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
              filterType === 'empty_due' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            খালি সিলিন্ডার বাকি ({toBn(customers.filter((c) => (c.emptyDue || 0) > 0).length)})
          </button>
          <button
            onClick={() => setFilterType('money_due')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
              filterType === 'money_due' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            টাকা বকেয়া ({toBn(customers.filter((c) => (c.dueAmount || 0) > 0).length)})
          </button>
          <button
            onClick={onOpenAddCustomer}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" />
            <span>নতুন কাস্টমার</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4">কাস্টমারের নাম ও ঠিকানা</th>
                <th className="py-3.5 px-4">মোবাইল নম্বর</th>
                <th className="py-3.5 px-4 text-center">বাকি খালি সিলিন্ডার</th>
                <th className="py-3.5 px-4 text-right">বকেয়া টাকা</th>
                <th className="py-3.5 px-4 text-center">লেজার খাতা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-10 text-center text-slate-400">
                    কোনো কাস্টমার পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((cust) => (
                  <tr
                    key={cust.id}
                    onClick={() => onSelectCustomer(cust)}
                    className="hover:bg-emerald-50/40 cursor-pointer transition"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 text-base">{cust.name}</div>
                      <div className="text-xs text-slate-500">{cust.address || 'ঠিকানা দেওয়া নেই'}</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">{cust.phone}</td>
                    <td className="py-3.5 px-4 text-center">
                      {(Number(cust.emptyDue) || 0) > 0 ? (
                        <span className="inline-block bg-red-100 text-red-700 border border-red-200 font-bold px-3 py-1 rounded-full text-xs">
                          {toBn(cust.emptyDue)} টি বাকি
                        </span>
                      ) : (
                        <span className="inline-block bg-emerald-100 text-emerald-700 font-semibold px-3 py-1 rounded-full text-xs">
                          পরিশোধিত (০)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {(Number(cust.dueAmount) || 0) > 0 ? (
                        <span className="font-bold text-amber-700 text-base">
                          {formatCurrency(cust.dueAmount)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-semibold">৳ ০</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCustomer(cust);
                        }}
                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-800 hover:text-white text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold transition"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>লেজার দেখুন</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. CUSTOMER LEDGER VIEW (Detailed History + A4 Print)
// ============================================================================
function CustomerLedgerView({ customer, transactions, onBack, onPrintLedger, onPrintInvoice, onQuickAction, tenantId, showToast }) {
  const handleVoidTransaction = async (tx) => {
    if (!window.confirm('এই লেনদেনটি বাতিল করতে চান?')) return;
    try {
      const txRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_transactions`, tx.id);
      const remaining = transactions.filter((item) => item.id !== tx.id && item.status !== 'void');
      const dueAmount = remaining.reduce((sum, item) => sum + (Number(item.dueChange) || 0), 0);
      const emptyDue = remaining.reduce((sum, item) => sum + (Number(item.emptyChange) || 0), 0);
      const custRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_customers`, customer.id);
      const inventorySnapshot = tx.type === 'SALE'
        ? await getDocs(collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`))
        : null;
      const inventoryDoc = inventorySnapshot?.docs.find((d) => d.data().brand === tx.brand);

      await runTransaction(db, async (transaction) => {
        const txSnap = await transaction.get(txRef);
        if (!txSnap.exists()) throw new Error('not_found');
        const txData = txSnap.data();
        if (txData.status === 'void') throw new Error('already_void');

        if (txData.type === 'SALE') {
          const emptyStockRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, 'empty_stock');

          if (inventoryDoc) {
            const inventoryItemRef = doc(
              db,
              'artifacts',
              appId,
              'public',
              'data',
              `tenants_${tenantId}_inventory`,
              inventoryDoc.id
            );
            const inventorySnap = await transaction.get(inventoryItemRef);
            const fullStock = Number(inventorySnap.data()?.fullStock) || 0;
            transaction.update(inventoryItemRef, {
              fullStock: fullStock + (Number(txData.qtySold) || 0),
              updatedAt: new Date().toISOString()
            });
          }
          const emptyStockSnap = await transaction.get(emptyStockRef);
          const emptyStock = Number(emptyStockSnap.data()?.emptyStock) || 0;
          transaction.set(emptyStockRef, {
            brand: 'খালি সিলিন্ডার',
            emptyStock: Math.max(0, emptyStock - (Number(txData.emptyReturned) || 0)),
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } else if (txData.type === 'RETURN') {
          const emptyStockRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, 'empty_stock');
          const emptyStockSnap = await transaction.get(emptyStockRef);
          const emptyStock = Number(emptyStockSnap.data()?.emptyStock) || 0;
          transaction.set(emptyStockRef, {
            brand: 'খালি সিলিন্ডার',
            emptyStock: Math.max(0, emptyStock - (Number(txData.emptyReturned) || 0)),
            updatedAt: new Date().toISOString()
          }, { merge: true });
        }

        transaction.update(txRef, { status: 'void', voidedAt: new Date().toISOString() });
        transaction.update(custRef, {
          dueAmount: Math.max(0, dueAmount),
          emptyDue: Math.max(0, emptyDue),
          lastTransactionAt: new Date().toISOString()
        });
      });
      showToast('লেনদেন বাতিল করে হিসাব পুনঃগণনা করা হয়েছে');
    } catch (err) {
      console.error('Void transaction error:', err);
      showToast('লেনদেন বাতিল করতে সমস্যা হয়েছে', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-4 py-2 rounded-xl text-sm font-bold transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>কাস্টমার তালিকায় ফিরুন</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onQuickAction('pos')}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>সিলিন্ডার বিক্রি</span>
          </button>
          <button
            onClick={() => onQuickAction('return')}
            className="bg-teal-600 hover:bg-teal-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            <span>খালি ফেরত / জমা</span>
          </button>
          <button
            onClick={onPrintLedger}
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
          >
            <Printer className="w-4 h-4" />
            <span>A4 সাইজে লেজার প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">কাস্টমার প্রোফাইল</span>
          <h2 className="text-2xl font-bold text-slate-900">{customer.name}</h2>
          <p className="text-sm text-slate-600 flex items-center gap-1.5">
            <Phone className="w-4 h-4 text-slate-400" /> {customer.phone}
          </p>
          {customer.address && (
            <p className="text-sm text-slate-600 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" /> {customer.address}
            </p>
          )}
        </div>

        <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 flex flex-col justify-center">
          <span className="text-xs font-bold text-red-700">বর্তমান পাওনা খালি সিলিন্ডার</span>
          <div className="text-3xl font-bold text-red-600 mt-1">
            {toBn(customer.emptyDue || 0)} টি
          </div>
          <span className="text-xs text-red-500 mt-1">কাস্টমারের কাছে জমা আছে</span>
        </div>

        <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 flex flex-col justify-center">
          <span className="text-xs font-bold text-amber-800">বর্তমান বকেয়া টাকার পরিমাণ</span>
          <div className="text-3xl font-bold text-amber-700 mt-1">
            {formatCurrency(customer.dueAmount || 0)}
          </div>
          <span className="text-xs text-amber-600 mt-1">মোট পরিশোধযোগ্য বকেয়া</span>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50">
          <h3 className="font-bold text-slate-800">লেনদেনের বিস্তারিত বিবরণী (Ledger Statement)</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">তারিখ</th>
                <th className="py-3 px-4">লেনদেনের ধরন ও বিবরণ</th>
                <th className="py-3 px-4 text-center">ভর্তি নিয়েছে</th>
                <th className="py-3 px-4 text-center">খালি দিয়েছে</th>
                <th className="py-3 px-4 text-center bg-red-50/70 text-red-800">খালি বাকি</th>
                <th className="py-3 px-4 text-right">মোট বিল</th>
                <th className="py-3 px-4 text-right">নগদ জমা</th>
                <th className="py-3 px-4 text-right bg-amber-50/70 text-amber-900">টাকা বাকি</th>
                <th className="py-3 px-4 text-center">মেমো</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-8 text-center text-slate-400">
                    এই কাস্টমারের কোনো লেনদেন পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDate(tx.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      {tx.type === 'SALE' ? (
                        <div>
                          <span className="font-bold text-slate-800">{tx.brand}</span>
                          {tx.note && <div className="text-xs text-slate-500">{tx.note}</div>}
                        </div>
                      ) : (
                        <div>
                          <span className="font-bold text-teal-700">খালি সিলিন্ডার ফেরত / বকেয়া জমা</span>
                          {tx.note && <div className="text-xs text-slate-500">{tx.note}</div>}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-semibold">
                      {tx.type === 'SALE' ? `${toBn(tx.qtySold)} টি` : '-'}
                    </td>
                    <td className="py-3 px-4 text-center font-semibold text-emerald-600">
                      {toBn(tx.emptyReturned || 0)} টি
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-red-600 bg-red-50/40">
                      {toBn(tx.balanceAfterEmpty ?? 0)} টি
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {tx.type === 'SALE' ? formatCurrency(tx.totalAmount) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600">
                      {formatCurrency(tx.paidAmount || 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-amber-800 bg-amber-50/40">
                      {formatCurrency(tx.balanceAfterDue ?? 0)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {tx.status === 'void' ? (
                        <span className="text-xs font-bold text-red-600">বাতিল</span>
                      ) : (
                        <div className="flex justify-center gap-1">
                          <button
                            onClick={() => onPrintInvoice(tx)}
                            className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-lg"
                            title="মেমো প্রিন্ট"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleVoidTransaction(tx)}
                            className="px-2 py-1 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                            title="লেনদেন বাতিল"
                          >
                            বাতিল
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 10. ADD NEW CUSTOMER MODAL (Tenant-Scoped)
// ============================================================================
function AddCustomerModal({ tenantId, onClose, showToast }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState('retail');
  const [initialDue, setInitialDue] = useState(0);
  const [initialEmptyDue, setInitialEmptyDue] = useState(0);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      showToast('কাস্টমারের নাম এবং মোবাইল নম্বর আবশ্যক', 'error');
      return;
    }

    setSaving(true);
    try {
      const custCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_customers`);
      const txCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_transactions`);
      const custRef = doc(custCol);
      const openingDue = Math.max(0, Number(initialDue) || 0);
      const openingEmpty = Math.max(0, Number(initialEmptyDue) || 0);
      await runTransaction(db, async (transaction) => {
        transaction.set(custRef, {
          tenantId,
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          customerType,
          dueAmount: openingDue,
          emptyDue: openingEmpty,
          createdAt: new Date().toISOString()
        });
        if (openingDue > 0 || openingEmpty > 0) {
          transaction.set(doc(txCol), {
            tenantId,
            type: 'OPENING',
            customerId: custRef.id,
            customerName: name.trim(),
            customerPhone: phone.trim(),
            customerType,
            totalAmount: openingDue,
            paidAmount: 0,
            dueChange: openingDue,
            emptyChange: openingEmpty,
            emptyReturned: 0,
            balanceAfterDue: openingDue,
            balanceAfterEmpty: openingEmpty,
            note: 'পূর্বের জের (Opening Balance)',
            createdAt: new Date().toISOString()
          });
        }
      });

      showToast('নতুন কাস্টমার সফলভাবে যোগ করা হয়েছে!');
      onClose();
    } catch (err) {
      console.error('Add customer error:', err);
      showToast('কাস্টমার যোগ করতে সমস্যা হয়েছে', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <h3 className="font-bold text-lg">নতুন কাস্টমার যোগ করুন</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">কাস্টমার / দোকানের নাম *</label>
            <input
              type="text"
              required
              placeholder="যেমন: আল-বারাকা হোটেল"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">মোবাইল নম্বর *</label>
            <input
              type="text"
              required
              placeholder="০১৭XX-XXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">ঠিকানা</label>
            <input
              type="text"
              placeholder="পাড়া, মহল্লা বা বাজারের নাম"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">ক্রেতার ধরন *</label>
            <select
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl bg-white"
            >
              <option value="retail">খুচরা ক্রেতা</option>
              <option value="wholesale">পাইকারী ক্রেতা</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-red-700 mb-1">পূর্বের পাওনা খালি সিলিন্ডার</label>
              <input
                type="number"
                min="0"
                value={initialEmptyDue}
                onChange={(e) => setInitialEmptyDue(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 border border-red-300 rounded-xl font-bold text-red-700 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-amber-800 mb-1">পূর্বের বকেয়া টাকা (৳)</label>
              <input
                type="number"
                min="0"
                value={initialDue}
                onChange={(e) => setInitialDue(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 border border-amber-300 rounded-xl font-bold text-amber-800 outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'কাস্টমার সেভ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 11. INVENTORY, REPORTS & STOCK ADJUSTMENT
// ============================================================================

function InventoryView({ tenantId, inventory, brands, transactions, customers, suppliers, purchases, supplierPayments, customBrands, showToast }) {
  const [selectedBrand, setSelectedBrand] = useState(brands[0] || DEFAULT_BRANDS[0]);
  const [fullStock, setFullStock] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [supplierPaymentAmount, setSupplierPaymentAmount] = useState('');
  const [savingSupplierPayment, setSavingSupplierPayment] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierAddress, setSupplierAddress] = useState('');
  const [purchaseSupplierId, setPurchaseSupplierId] = useState('');
  const [purchaseBrand, setPurchaseBrand] = useState(brands[0] || DEFAULT_BRANDS[0]);
  const [purchaseQty, setPurchaseQty] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [dealerSalePrice, setDealerSalePrice] = useState('');
  const [retailPrice, setRetailPrice] = useState('');
  const [purchasePaid, setPurchasePaid] = useState('');
  const purchaseTotalAmount = (Number(purchaseQty) || 0) * (Number(wholesalePrice) || 0);
  const [newBrandName, setNewBrandName] = useState('');
  const [editingBrandId, setEditingBrandId] = useState('');
  const [editingBrandName, setEditingBrandName] = useState('');

  const handleAddBrand = async (e) => {
    e.preventDefault();
    const name = newBrandName.trim();
    if (!name) {
      showToast('সিলিন্ডারের ব্র্যান্ড / ধরন লিখুন', 'error');
      return;
    }
    if (brands.some((brand) => brand.trim() === name)) {
      showToast('এই ব্র্যান্ড / ধরনটি ইতিমধ্যে আছে', 'error');
      return;
    }
    try {
      const brandsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_brands`);
      await addDoc(brandsCol, {
        tenantId,
        name,
        createdAt: new Date().toISOString()
      });
      setNewBrandName('');
      showToast('নতুন সিলিন্ডার ব্র্যান্ড / ধরন যুক্ত হয়েছে!');
    } catch (err) {
      console.error('Add inventory brand error:', err);
      showToast('ব্র্যান্ড / ধরন যোগ করতে সমস্যা হয়েছে', 'error');
    }
  };

  const handleEditBrand = async (brand) => {
    const name = editingBrandName.trim();
    if (!name) {
      showToast('সিলিন্ডারের নতুন নাম লিখুন', 'error');
      return;
    }
    if (brands.some((item) => item !== brand.name && item.trim() === name)) {
      showToast('এই ব্র্যান্ড / ধরনটি ইতিমধ্যে আছে', 'error');
      return;
    }
    try {
      const brandsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_brands`);
      await updateDoc(doc(brandsCol, brand.id), {
        name,
        updatedAt: new Date().toISOString()
      });
      const inventorySnapshot = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`));
      const batch = writeBatch(db);
      inventorySnapshot.docs.forEach((inventoryDoc) => {
        if (inventoryDoc.data().brand === brand.name) {
          batch.update(doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, inventoryDoc.id), {
            brand: name,
            updatedAt: new Date().toISOString()
          });
        }
      });
      await batch.commit();
      setEditingBrandId('');
      setEditingBrandName('');
      showToast('সিলিন্ডার ব্র্যান্ড / ধরন সম্পাদনা হয়েছে!');
    } catch (err) {
      console.error('Edit inventory brand error:', err);
      showToast('ব্র্যান্ড / ধরন সম্পাদনা করতে সমস্যা হয়েছে', 'error');
    }
  };

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    if (!supplierName.trim()) {
      showToast('সাপ্লায়ারের নাম লিখুন', 'error');
      return;
    }
    try {
      const suppliersCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_suppliers`);
      await addDoc(suppliersCol, {
        tenantId,
        name: supplierName.trim(),
        phone: supplierPhone.trim(),
        address: supplierAddress.trim(),
        dueAmount: 0,
        createdAt: new Date().toISOString()
      });
      setSupplierName('');
      setSupplierPhone('');
      setSupplierAddress('');
      showToast('সাপ্লায়ার সফলভাবে যোগ হয়েছে!');
    } catch (err) {
      console.error('Add supplier error:', err);
      showToast('সাপ্লায়ার যোগ করতে সমস্যা হয়েছে', 'error');
    }
  };

  const handlePurchase = async (e) => {
    e.preventDefault();
    if (!purchaseSupplierId) {
      showToast('সাপ্লায়ার নির্বাচন করুন', 'error');
      return;
    }
    const qty = Number(purchaseQty);
    const wholesale = Number(wholesalePrice);
    const dealer = Number(dealerSalePrice);
    const retail = Number(retailPrice);
    if (
      !Number.isInteger(qty) ||
      qty < 1 ||
      !Number.isFinite(wholesale) ||
      wholesale <= 0 ||
      !Number.isFinite(dealer) ||
      dealer <= 0 ||
      !Number.isFinite(retail) ||
      retail <= 0
    ) {
      showToast('সংখ্যা, ক্রয়মূল্য, পাইকারী বিক্রয়মূল্য ও খুচরা বিক্রয়মূল্য সঠিকভাবে লিখুন', 'error');
      return;
    }

    const totalAmount = purchaseTotalAmount;
    const paidAmount = purchasePaid === '' ? 0 : Number(purchasePaid);
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > totalAmount) {
      showToast('পরিশোধের পরিমাণ মোট ক্রয়মূল্যের বেশি হতে পারবে না', 'error');
      return;
    }

    setSaving(true);
    try {
      const supplier = suppliers.find((item) => item.id === purchaseSupplierId);
      const dueAmount = totalAmount - paidAmount;
      const purchaseCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_purchases`);
      const purchaseRef = doc(purchaseCol);
      const inventoryRef = inventory.find((item) => item.brand === purchaseBrand);
      const inventoryCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`);
      const inventoryDoc = inventoryRef
        ? doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, inventoryRef.id)
        : doc(inventoryCol);
      const supplierRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_suppliers`, purchaseSupplierId);

      await runTransaction(db, async (transaction) => {
        const inventorySnap = await transaction.get(inventoryDoc);
        const supplierSnap = await transaction.get(supplierRef);
        const currentStock = Number(inventorySnap.data()?.fullStock) || 0;
        const currentSupplierDue = Number(supplierSnap.data()?.dueAmount) || 0;
        const createdAt = new Date().toISOString();

        transaction.set(inventoryDoc, {
          brand: purchaseBrand,
          fullStock: currentStock + qty,
          wholesalePrice: wholesale,
          dealerSalePrice: dealer,
          retailPrice: retail,
          updatedAt: createdAt
        }, { merge: true });
        transaction.update(supplierRef, {
          dueAmount: currentSupplierDue + dueAmount,
          updatedAt: createdAt
        });
        transaction.set(purchaseRef, {
          tenantId,
          supplierId: purchaseSupplierId,
          supplierName: supplier?.name || '',
          supplierPhone: supplier?.phone || '',
          brand: purchaseBrand,
          qty,
          wholesalePrice: wholesale,
          dealerSalePrice: dealer,
          retailPrice: retail,
          totalAmount,
          paidAmount,
          dueAmount,
          createdAt
        });
      });

      setPurchaseQty('');
      setWholesalePrice('');
      setDealerSalePrice('');
      setRetailPrice('');
      setPurchasePaid('');
      showToast('পণ্যের ক্রয় হিসাব সফলভাবে সংরক্ষণ হয়েছে!');
    } catch (err) {
      console.error('Purchase error:', err);
      showToast('পণ্য ক্রয় সংরক্ষণ করতে সমস্যা হয়েছে', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSupplierPayment = async (e) => {
    e.preventDefault();
    const amount = Number(supplierPaymentAmount);
    const supplier = suppliers.find((item) => item.id === selectedSupplierId);
    if (!supplier || !Number.isFinite(amount) || amount <= 0) {
      showToast('সঠিক পরিশোধের পরিমাণ লিখুন', 'error');
      return;
    }

    setSavingSupplierPayment(true);
    try {
      const supplierRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_suppliers`, supplier.id);
      const paymentsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_supplierPayments`);
      const paymentRef = doc(paymentsCol);
      await runTransaction(db, async (transaction) => {
        const supplierSnap = await transaction.get(supplierRef);
        const currentDue = Number(supplierSnap.data()?.dueAmount) || 0;
        if (amount > currentDue) {
          throw new Error('payment_exceeds_due');
        }
        const createdAt = new Date().toISOString();
        transaction.update(supplierRef, {
          dueAmount: currentDue - amount,
          updatedAt: createdAt
        });
        transaction.set(paymentRef, {
          tenantId,
          supplierId: supplier.id,
          supplierName: supplier.name,
          amount,
          createdAt
        });
      });
      setSupplierPaymentAmount('');
      showToast('সাপ্লায়ারকে পরিশোধের হিসাব সংরক্ষণ হয়েছে!');
    } catch (err) {
      console.error('Supplier payment error:', err);
      showToast(
        err.message === 'payment_exceeds_due'
          ? 'পরিশোধের পরিমাণ সাপ্লায়ারের বর্তমান বকেয়ার বেশি হতে পারবে না'
          : 'সাপ্লায়ার পরিশোধ সংরক্ষণ করতে সমস্যা হয়েছে',
        'error'
      );
    } finally {
      setSavingSupplierPayment(false);
    }
  };

  const handleSetStock = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const col = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`);
      const existing = inventory.find((item) => item.brand === selectedBrand);
      const ref = existing
        ? doc(db, 'artifacts', appId, 'public', 'data', `tenants_${tenantId}_inventory`, existing.id)
        : doc(col);

      await setDoc(ref, {
        brand: selectedBrand,
        fullStock: Math.max(0, Number(fullStock) || 0),
        updatedAt: new Date().toISOString()
      }, { merge: true });
      setFullStock('');
      showToast('সিলিন্ডার স্টক সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      console.error('Inventory update error:', err);
      showToast('স্টক আপডেট করতে সমস্যা হয়েছে', 'error');
    } finally {
      setSaving(false);
    }
  };

  const downloadCsv = (filename, rows) => {
    if (!rows.length) return;
    const csv = '\uFEFF' + rows.map((row) =>
      row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')
    ).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportCustomers = () => {
    downloadCsv('customers.csv', [
      ['নাম', 'মোবাইল', 'ঠিকানা', 'বকেয়া টাকা', 'বাকি খালি সিলিন্ডার'],
      ...customers.map((c) => [c.name, c.phone, c.address, c.dueAmount || 0, c.emptyDue || 0])
    ]);
  };

  const exportTransactions = () => {
    downloadCsv('transactions.csv', [
      ['তারিখ', 'ধরন', 'কাস্টমার', 'ব্র্যান্ড', 'সংখ্যা', 'মোট বিল', 'নগদ জমা', 'টাকা বাকি', 'খালি ফেরত', 'খালি বাকি'],
      ...transactions.map((tx) => [
        tx.createdAt,
        tx.type,
        tx.customerName,
        tx.brand || '',
        tx.qtySold || 0,
        tx.totalAmount || 0,
        tx.paidAmount || 0,
        tx.balanceAfterDue || 0,
        tx.emptyReturned || 0,
        tx.balanceAfterEmpty || 0
      ])
    ]);
  };

  const stockRows = inventory.filter((item) => item.brand !== 'খালি সিলিন্ডার');
  const emptyStock = inventory.find((item) => item.brand === 'খালি সিলিন্ডার')?.emptyStock || 0;
  const selectedSupplier = suppliers.find((supplier) => supplier.id === selectedSupplierId);
  const supplierLedgerEntries = selectedSupplier
    ? [
        ...purchases
          .filter((purchase) => purchase.supplierId === selectedSupplier.id)
          .map((purchase) => ({
            id: `purchase-${purchase.id}`,
            createdAt: purchase.createdAt,
            description: `${purchase.brand} — ${toBn(purchase.qty)} টি`,
            debit: Number(purchase.totalAmount) || 0,
            credit: Number(purchase.paidAmount) || 0
          })),
        ...supplierPayments
          .filter((payment) => payment.supplierId === selectedSupplier.id)
          .map((payment) => ({
            id: `payment-${payment.id}`,
            createdAt: payment.createdAt,
            description: 'সাপ্লায়ারকে পরিশোধ',
            debit: 0,
            credit: Number(payment.amount) || 0
          }))
      ]
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || a.id.localeCompare(b.id))
        .reduce((entries, entry) => {
          const previousBalance = entries.length ? entries[entries.length - 1].balance : 0;
          entries.push({ ...entry, balance: previousBalance + entry.debit - entry.credit });
          return entries;
        }, [])
    : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-sm font-semibold text-slate-500">গ্যাসভর্তি সিলিন্ডার মোট</p>
          <p className="text-3xl font-bold text-emerald-600 mt-2">
            {toBn(stockRows.reduce((sum, item) => sum + (Number(item.fullStock) || 0), 0))} টি
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-sm font-semibold text-slate-500">ফেরত পাওয়া খালি সিলিন্ডার</p>
          <p className="text-3xl font-bold text-teal-600 mt-2">{toBn(emptyStock)} টি</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-sm font-semibold text-slate-500">কাস্টমারের কাছে খালি বাকি</p>
          <p className="text-3xl font-bold text-red-600 mt-2">
            {toBn(customers.reduce((sum, c) => sum + (Number(c.emptyDue) || 0), 0))} টি
          </p>
        </div>
        <div className="bg-slate-900 rounded-2xl border border-slate-700 p-5">
          <p className="text-sm font-semibold text-slate-300">দোকানে মোট সিলিন্ডার (গ্যাসভর্তি + খালি)</p>
          <p className="text-3xl font-bold text-white mt-2">
            {toBn(
              stockRows.reduce((sum, item) => sum + (Number(item.fullStock) || 0), 0) +
              (Number(emptyStock) || 0)
            )} টি
          </p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800">সিলিন্ডারের ব্র্যান্ড / ধরন</h2>
            <p className="text-xs text-slate-500 mt-1">নতুন কোম্পানি বা সাইজ যোগ ও বিদ্যমান কাস্টম ব্র্যান্ডের নাম সম্পাদনা করুন।</p>
          </div>
          <form onSubmit={handleAddBrand} className="flex gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="যেমন: সেনা এলপিজি (১২ কেজি)"
              className="flex-1 sm:w-72 px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
            <button type="submit" className="bg-slate-900 text-white px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap">
              যোগ করুন
            </button>
          </form>
        </div>
        {customBrands?.length > 0 && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
            {customBrands.map((brand) => (
              <div key={brand.id} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2">
                {editingBrandId === brand.id ? (
                  <>
                    <input
                      value={editingBrandName}
                      onChange={(e) => setEditingBrandName(e.target.value)}
                      className="flex-1 px-3 py-2 border border-emerald-300 rounded-lg text-sm"
                    />
                    <button type="button" onClick={() => handleEditBrand(brand)} className="bg-emerald-600 text-white px-3 py-2 rounded-lg text-xs font-bold">সেভ</button>
                    <button type="button" onClick={() => setEditingBrandId('')} className="text-slate-500 px-2 py-2 text-xs">বাতিল</button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 px-2.5 py-2 text-sm font-semibold">{brand.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBrandId(brand.id);
                        setEditingBrandName(brand.name);
                      }}
                      className="bg-white border border-slate-300 hover:bg-slate-900 hover:text-white px-3 py-2 rounded-lg text-xs font-bold"
                    >
                      এডিট
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAddSupplier} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-800">নতুন সাপ্লায়ার</h2>
          <input
            required
            value={supplierName}
            onChange={(e) => setSupplierName(e.target.value)}
            placeholder="সাপ্লায়ারের নাম"
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
          />
          <input
            value={supplierPhone}
            onChange={(e) => setSupplierPhone(e.target.value)}
            placeholder="মোবাইল নম্বর"
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
          />
          <input
            value={supplierAddress}
            onChange={(e) => setSupplierAddress(e.target.value)}
            placeholder="ঠিকানা"
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
          />
          <button className="w-full bg-slate-900 text-white font-bold py-2.5 rounded-xl">সাপ্লায়ার যোগ করুন</button>
        </form>

        <form onSubmit={handlePurchase} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-800">পণ্য ক্রয় / স্টক গ্রহণ</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">সাপ্লায়ার *</span>
              <select
                required
                value={purchaseSupplierId}
                onChange={(e) => setPurchaseSupplierId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              >
                <option value="">সাপ্লায়ার নির্বাচন করুন</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">পণ্য / সিলিন্ডারের ধরন</span>
              <select
                value={purchaseBrand}
                onChange={(e) => setPurchaseBrand(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              >
                {brands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">ক্রয়ের সংখ্যা *</span>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={purchaseQty}
                onChange={(e) => setPurchaseQty(e.target.value)}
                placeholder="যেমন: ১০"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">পাইকারী ক্রয়মূল্য (প্রতি পণ্য) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                placeholder="প্রতি পণ্যের ক্রয়মূল্য"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">খুচরা বিক্রয়মূল্য (প্রতি পণ্য) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={retailPrice}
                onChange={(e) => setRetailPrice(e.target.value)}
                placeholder="প্রতি পণ্যের বিক্রয়মূল্য"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">পাইকারী বিক্রয়মূল্য (প্রতি পণ্য) *</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={dealerSalePrice}
                onChange={(e) => setDealerSalePrice(e.target.value)}
                placeholder="পাইকারী দোকানের জন্য দর"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">এখন পরিশোধ (ঐচ্ছিক)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                max={purchaseTotalAmount || undefined}
                value={purchasePaid}
                onChange={(e) => setPurchasePaid(e.target.value)}
                placeholder="ফাঁকা রাখলে বাকি থাকবে"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
              />
            </label>
          </div>
          <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
            <span className="font-semibold text-emerald-900">মোট ক্রয়মূল্য (সংখ্যা × পাইকারী ক্রয়মূল্য)</span>
            <span className="text-lg font-bold text-emerald-800">{formatCurrency(purchaseTotalAmount)}</span>
          </div>
          <button disabled={saving} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl">
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'ক্রয় হিসাব ও স্টক আপডেট করুন'}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSetStock} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-800">বর্তমান গ্যাসভর্তি স্টক সেট করুন</h2>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">সিলিন্ডারের ব্র্যান্ড / ধরন</label>
            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
            >
              {brands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">স্টক সংখ্যা</label>
            <input
              type="number"
              min="0"
              required
              value={fullStock}
              onChange={(e) => setFullStock(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl"
            />
          </div>
          <button disabled={saving} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl">
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'স্টক সংরক্ষণ করুন'}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4">রিপোর্ট এক্সপোর্ট</h2>
          <div className="space-y-3">
            <button onClick={exportCustomers} className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-bold">
              কাস্টমার তালিকা ও বকেয়া CSV ডাউনলোড
            </button>
            <button onClick={exportTransactions} className="w-full bg-teal-700 hover:bg-teal-800 text-white py-3 rounded-xl font-bold">
              লেনদেন রিপোর্ট CSV ডাউনলোড
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200"><h2 className="font-bold">সাপ্লায়ার তালিকা</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <tbody className="divide-y">
                {suppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td className="p-3"><div className="font-bold">{supplier.name}</div><div className="text-xs text-slate-500">{supplier.phone}</div></td>
                    <td className="p-3 text-right font-bold text-amber-700">{formatCurrency(supplier.dueAmount || 0)} বাকি</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSupplierId(supplier.id);
                          setSupplierPaymentAmount('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold whitespace-nowrap"
                      >
                        লেজার দেখুন
                      </button>
                    </td>
                  </tr>
                ))}
                {suppliers.length === 0 && <tr><td colSpan="3" className="p-6 text-center text-slate-400">কোনো সাপ্লায়ার নেই।</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200"><h2 className="font-bold">সাম্প্রতিক ক্রয় হিসাব</h2></div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr><th className="p-3 text-left">পণ্য / সাপ্লায়ার</th><th className="p-3 text-right">সংখ্যা</th><th className="p-3 text-right">ক্রয়মূল্য</th><th className="p-3 text-right">পাইকারী বিক্রয়দর</th><th className="p-3 text-right">খুচরা বিক্রয়দর</th><th className="p-3 text-right">মোট ক্রয়মূল্য</th><th className="p-3 text-right">বাকি</th></tr></thead>
              <tbody className="divide-y">
                {purchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td className="p-3"><div className="font-bold">{purchase.brand}</div><div className="text-xs text-slate-500">{purchase.supplierName}</div></td>
                    <td className="p-3 text-right">{toBn(purchase.qty)} টি</td>
                    <td className="p-3 text-right">{purchase.wholesalePrice ? formatCurrency(purchase.wholesalePrice) : '-'}</td>
                    <td className="p-3 text-right">{purchase.dealerSalePrice ? formatCurrency(purchase.dealerSalePrice) : '-'}</td>
                    <td className="p-3 text-right">{purchase.retailPrice ? formatCurrency(purchase.retailPrice) : '-'}</td>
                    <td className="p-3 text-right font-semibold">{formatCurrency(purchase.totalAmount)}</td>
                    <td className="p-3 text-right font-bold text-amber-700">{formatCurrency(purchase.dueAmount)}</td>
                  </tr>
                ))}
                {purchases.length === 0 && <tr><td colSpan="7" className="p-6 text-center text-slate-400">কোনো ক্রয় হিসাব নেই।</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200"><h2 className="font-bold">ব্র্যান্ডভিত্তিক স্টক</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left p-3">ব্র্যান্ড / সাইজ</th>
                <th className="text-right p-3">গ্যাসভর্তি স্টক</th>
                <th className="text-right p-3">ক্রয়মূল্য</th>
                <th className="text-right p-3">পাইকারী বিক্রয়দর</th>
                <th className="text-right p-3">খুচরা বিক্রয়দর</th>
                <th className="text-right p-3">সর্বশেষ আপডেট</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {stockRows.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 font-semibold">{item.brand}</td>
                  <td className="p-3 text-right font-bold text-emerald-700">{toBn(item.fullStock || 0)} টি</td>
                  <td className="p-3 text-right">{item.wholesalePrice ? formatCurrency(item.wholesalePrice) : '-'}</td>
                  <td className="p-3 text-right">{item.dealerSalePrice ? formatCurrency(item.dealerSalePrice) : '-'}</td>
                  <td className="p-3 text-right">{item.retailPrice ? formatCurrency(item.retailPrice) : '-'}</td>
                  <td className="p-3 text-right text-slate-500">{formatDate(item.updatedAt)}</td>
                </tr>
              ))}
              {stockRows.length === 0 && (
                <tr><td colSpan="6" className="p-8 text-center text-slate-400">এখনো কোনো স্টক সেট করা হয়নি।</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSupplier && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-lg">{selectedSupplier.name} — সাপ্লায়ার লেজার</h2>
                <p className="text-sm text-slate-300">{selectedSupplier.phone || selectedSupplier.address || ''}</p>
              </div>
              <button onClick={() => setSelectedSupplierId('')} className="text-slate-300 hover:text-white" aria-label="লেজার বন্ধ করুন">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-5">
              <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 p-4">
                <span className="font-semibold text-amber-900">বর্তমান বকেয়া</span>
                <span className="text-xl font-bold text-amber-800">{formatCurrency(selectedSupplier.dueAmount || 0)}</span>
              </div>

              <form onSubmit={handleSupplierPayment} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={Number(selectedSupplier.dueAmount) || 0}
                  required
                  value={supplierPaymentAmount}
                  onChange={(e) => setSupplierPaymentAmount(e.target.value)}
                  placeholder="পরিশোধের পরিমাণ"
                  className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-xl"
                />
                <button
                  type="submit"
                  disabled={savingSupplierPayment || Number(selectedSupplier.dueAmount) <= 0}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl"
                >
                  {savingSupplierPayment ? 'সংরক্ষণ হচ্ছে...' : 'পরিশোধ যোগ করুন'}
                </button>
              </form>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-3 text-left">তারিখ</th>
                      <th className="p-3 text-left">বিবরণ</th>
                      <th className="p-3 text-right">ক্রয়</th>
                      <th className="p-3 text-right">পরিশোধ</th>
                      <th className="p-3 text-right">ব্যালেন্স</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[...supplierLedgerEntries].reverse().map((entry) => (
                      <tr key={entry.id}>
                        <td className="p-3 whitespace-nowrap">{formatDate(entry.createdAt)}</td>
                        <td className="p-3">{entry.description}</td>
                        <td className="p-3 text-right">{entry.debit ? formatCurrency(entry.debit) : '-'}</td>
                        <td className="p-3 text-right text-emerald-700">{entry.credit ? formatCurrency(entry.credit) : '-'}</td>
                        <td className="p-3 text-right font-bold">{formatCurrency(entry.balance)}</td>
                      </tr>
                    ))}
                    {supplierLedgerEntries.length === 0 && (
                      <tr><td colSpan="5" className="p-6 text-center text-slate-400">এই সাপ্লায়ারের কোনো ক্রয় বা পরিশোধের হিসাব নেই।</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 12. SHOP SETTINGS & CUSTOM BRANDS VIEW
// ============================================================================
function ShopSettingsView({ shopProfile, customBrands, showToast }) {
  const [shopName, setShopName] = useState(shopProfile?.shopName || '');
  const [ownerName, setOwnerName] = useState(shopProfile?.ownerName || '');
  const [phone, setPhone] = useState(shopProfile?.phone || '');
  const [address, setAddress] = useState(shopProfile?.address || '');
  const [newBrand, setNewBrand] = useState('');
  const [editingBrandId, setEditingBrandId] = useState('');
  const [editingBrandName, setEditingBrandName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const shopDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'shops', shopProfile.uid);
      await updateDoc(shopDocRef, {
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        updatedAt: new Date().toISOString()
      });
      showToast('দোকানের তথ্য সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      console.error('Update shop error:', err);
      showToast('তথ্য আপডেট করতে সমস্যা হয়েছে', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCustomBrand = async (e) => {
    e.preventDefault();
    if (!newBrand.trim()) return;
    try {
      const brandsCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${shopProfile.tenantId}_brands`);
      await addDoc(brandsCol, {
        name: newBrand.trim(),
        createdAt: new Date().toISOString()
      });
      setNewBrand('');
      showToast('নতুন সিলিন্ডার ব্র্যান্ড যুক্ত হয়েছে!');
    } catch (err) {
      console.error('Add brand error:', err);
      showToast('ব্র্যান্ড যোগ করতে সমস্যা হয়েছে', 'error');
    }
  };

  const handleEditBrand = async (brand) => {
    if (!editingBrandName.trim()) return;
    try {
      const brandRef = doc(db, 'artifacts', appId, 'public', 'data', `tenants_${shopProfile.tenantId}_brands`, brand.id);
      await updateDoc(brandRef, {
        name: editingBrandName.trim(),
        updatedAt: new Date().toISOString()
      });
      const oldName = brand.name;
      const newName = editingBrandName.trim();
      const inventoryCol = collection(db, 'artifacts', appId, 'public', 'data', `tenants_${shopProfile.tenantId}_inventory`);
      const inventorySnapshot = await getDocs(inventoryCol);
      const batch = writeBatch(db);
      inventorySnapshot.docs.forEach((inventoryDoc) => {
        if (inventoryDoc.data().brand === oldName) {
          batch.update(doc(inventoryCol, inventoryDoc.id), { brand: newName, updatedAt: new Date().toISOString() });
        }
      });
      await batch.commit();
      setEditingBrandId('');
      setEditingBrandName('');
      showToast('পণ্যের নাম সফলভাবে পরিবর্তন হয়েছে!');
    } catch (err) {
      console.error('Edit brand error:', err);
      showToast('পণ্যের নাম পরিবর্তন করতে সমস্যা হয়েছে', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-slate-800 mb-1">দোকানের প্রোফাইল ও প্রিন্ট হেডার</h2>
        <p className="text-xs text-slate-500 mb-5">এই তথ্যগুলো A4 সাইজের মেমো এবং লেজার প্রিন্টের উপরে দেখা যাবে।</p>

        <form onSubmit={handleUpdateProfile} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">দোকানের নাম</label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">প্রোপ্রাইটর / মালিকের নাম</label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">মোবাইল নম্বর</label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">দোকানের ঠিকানা</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow transition"
          >
            {saving ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য আপডেট করুন'}
          </button>
        </form>
      </div>

      <div className="space-y-6">
        {/* Custom Cylinder Brand Manager */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h3 className="font-bold text-slate-800 text-base mb-1">কাস্টম সিলিন্ডার ব্র্যান্ড / সাইজ</h3>
          <p className="text-xs text-slate-500 mb-3">
            তালিকার বাইরে অন্য কোনো কোম্পানি বা সাইজের সিলিন্ডার যোগ করতে নিচে লিখুন।
          </p>
          <form onSubmit={handleAddCustomBrand} className="flex gap-2">
            <input
              type="text"
              placeholder="যেমন: সেনা এলপিজি (১২ কেজি)"
              value={newBrand}
              onChange={(e) => setNewBrand(e.target.value)}
              className="flex-1 px-3.5 py-2 border border-slate-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold"
            >
              যোগ করুন
            </button>
          </form>
          {customBrands.length > 0 && (
            <div className="mt-3 space-y-2">
              {customBrands.map((brand) => (
                <div key={brand.id} className="flex items-center gap-2">
                  {editingBrandId === brand.id ? (
                    <>
                      <input
                        value={editingBrandName}
                        onChange={(e) => setEditingBrandName(e.target.value)}
                        className="flex-1 px-3 py-2 border border-emerald-300 rounded-xl text-sm"
                      />
                      <button type="button" onClick={() => handleEditBrand(brand)} className="bg-emerald-600 text-white px-3 py-2 rounded-xl text-xs font-bold">সংরক্ষণ</button>
                      <button type="button" onClick={() => setEditingBrandId('')} className="text-slate-500 px-2 py-2 text-xs">বাতিল</button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-2 rounded-lg text-xs font-semibold">
                        {brand.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBrandId(brand.id);
                          setEditingBrandName(brand.name);
                        }}
                        className="bg-slate-100 hover:bg-slate-800 hover:text-white px-3 py-2 rounded-xl text-xs font-bold"
                      >
                        এডিট
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-base mb-2">
            <ShieldCheck className="w-5 h-5" />
            <h3>আপনার দোকানের ডেটা নিরাপত্তা</h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed mb-4">
            আপনার অ্যাকাউন্টটি সম্পূর্ণ আলাদা ডেটাবেস স্পেসে সুরক্ষিত। অন্য কোনো দোকানদার আপনার কাস্টমার বা বিক্রির হিসাব দেখতে পারবে না।
          </p>
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">ভেরিফাইড ইমেইল:</span>
              <span className="font-semibold text-white">{shopProfile.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">আইসোলেটেড Tenant ID:</span>
              <span className="font-mono font-bold text-emerald-400">{shopProfile.tenantId.slice(0, 16)}...</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// ============================================================================
// 12. A4 PRINTABLE DOCUMENT COMPONENT
// ============================================================================
function A4PrintDocument({ shopProfile, printData }) {
  const { type, data } = printData;

  return (
    <div className="w-full max-w-[210mm] mx-auto bg-white text-black p-4">
      <div className="border-b-2 border-black pb-4 mb-5 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{shopProfile.shopName}</h1>
        {shopProfile.ownerName && (
          <p className="text-xs font-semibold mt-0.5">প্রোপ্রাইটর: {shopProfile.ownerName}</p>
        )}
        <p className="text-sm mt-1">
          {shopProfile.address} {shopProfile.phone ? `• মোবাইল: ${shopProfile.phone}` : ''}
        </p>
        <div className="mt-2 inline-block border border-black px-4 py-1 text-xs font-bold uppercase">
          {type === 'invoice' ? 'ক্যাশ মেমো / ডেলিভারি চালান' : 'কাস্টমার লেজার স্টেটমেন্ট (খতিয়ান)'}
        </div>
      </div>

      {type === 'invoice' && (
        <div className="space-y-5">
          <div className="flex justify-between text-sm border border-gray-400 p-3 rounded">
            <div className="space-y-1">
              <div><strong>কাস্টমারের নাম:</strong> {data.customerName}</div>
              <div><strong>মোবাইল:</strong> {data.customerPhone || 'প্রযোজ্য নয়'}</div>
              {data.customerAddress && <div><strong>ঠিকানা:</strong> {data.customerAddress}</div>}
            </div>
            <div className="text-right space-y-1">
              <div><strong>ভাউচার নং:</strong> #{(data.id || '001').slice(-6).toUpperCase()}</div>
              <div><strong>তারিখ:</strong> {formatDate(data.createdAt)}</div>
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-sm">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black py-2 px-3 text-left">বিবরণ</th>
                <th className="border border-black py-2 px-3 text-center">পরিমাণ</th>
                <th className="border border-black py-2 px-3 text-right">দর (৳)</th>
                <th className="border border-black py-2 px-3 text-right">মোট টাকা (৳)</th>
              </tr>
            </thead>
            <tbody>
              {data.type === 'SALE' ? (
                <tr>
                  <td className="border border-black py-3 px-3">
                    <div className="font-bold">{data.brand}</div>
                    {data.note && <div className="text-xs text-gray-600 mt-1">নোট: {data.note}</div>}
                  </td>
                  <td className="border border-black py-3 px-3 text-center font-bold">
                    {toBn(data.qtySold)} টি
                  </td>
                  <td className="border border-black py-3 px-3 text-right">
                    {formatCurrency(data.unitPrice)}
                  </td>
                  <td className="border border-black py-3 px-3 text-right font-bold">
                    {formatCurrency(data.totalAmount)}
                  </td>
                </tr>
              ) : (
                <tr>
                  <td className="border border-black py-3 px-3" colSpan="3">
                    <div className="font-bold">বকেয়া খালি সিলিন্ডার ফেরত ও নগদ টাকা জমা</div>
                    {data.note && <div className="text-xs text-gray-600 mt-1">নোট: {data.note}</div>}
                  </td>
                  <td className="border border-black py-3 px-3 text-right font-bold">
                    {formatCurrency(data.paidAmount)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="border-2 border-black p-3">
              <h3 className="font-bold text-sm border-b border-black pb-1 mb-2">
                খালি সিলিন্ডারের হিসাব
              </h3>
              <div className="space-y-1 text-sm">
                {data.type === 'SALE' && (
                  <div className="flex justify-between">
                    <span>গ্যাসভর্তি সিলিন্ডার নিয়েছেন:</span>
                    <strong>{toBn(data.qtySold)} টি</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>খালি সিলিন্ডার জমা দিয়েছেন:</span>
                  <strong>{toBn(data.emptyReturned || 0)} টি</strong>
                </div>
                <div className="flex justify-between border-t border-black pt-1.5 mt-1.5 text-base font-bold">
                  <span>সর্বমোট পাওনা খালি সিলিন্ডার:</span>
                  <span>{toBn(data.balanceAfterEmpty ?? 0)} টি</span>
                </div>
              </div>
            </div>

            <div className="border-2 border-black p-3">
              <h3 className="font-bold text-sm border-b border-black pb-1 mb-2">
                টাকার হিসাব বিবরণী
              </h3>
              <div className="space-y-1 text-sm">
                {data.type === 'SALE' && (
                  <div className="flex justify-between">
                    <span>বর্তমান বিল:</span>
                    <strong>{formatCurrency(data.totalAmount)}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>নগদ জমা:</span>
                  <strong>{formatCurrency(data.paidAmount || 0)}</strong>
                </div>
                <div className="flex justify-between border-t border-black pt-1.5 mt-1.5 text-base font-bold">
                  <span>সর্বমোট বকেয়া টাকা:</span>
                  <span>{formatCurrency(data.balanceAfterDue ?? 0)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-between items-end pt-16 text-xs">
            <div className="border-t border-black px-6 pt-1">ক্রেতার স্বাক্ষর</div>
            <div className="border-t border-black px-6 pt-1">বিক্রেতার স্বাক্ষর</div>
          </div>
        </div>
      )}

      {type === 'ledger' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center border border-black p-3 text-sm">
            <div>
              <div className="text-base font-bold">কাস্টমার: {data.customer.name}</div>
              <div>মোবাইল: {data.customer.phone}</div>
              {data.customer.address && <div>ঠিকানা: {data.customer.address}</div>}
            </div>
            <div className="text-right space-y-1">
              <div className="font-bold text-base">
                মোট পাওনা খালি সিলিন্ডার: {toBn(data.customer.emptyDue || 0)} টি
              </div>
              <div className="font-bold text-base">
                মোট বকেয়া টাকা: {formatCurrency(data.customer.dueAmount || 0)}
              </div>
              <div className="text-xs text-gray-600">প্রিন্টের তারিখ: {formatDate(new Date().toISOString())}</div>
            </div>
          </div>

          <table className="w-full border-collapse border border-black text-xs">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black py-2 px-2 text-left">তারিখ</th>
                <th className="border border-black py-2 px-2 text-left">বিবরণ</th>
                <th className="border border-black py-2 px-2 text-center">ভর্তি নিয়েছে</th>
                <th className="border border-black py-2 px-2 text-center">খালি দিয়েছে</th>
                <th className="border border-black py-2 px-2 text-center">খালি বাকি</th>
                <th className="border border-black py-2 px-2 text-right">মোট বিল</th>
                <th className="border border-black py-2 px-2 text-right">জমা টাকা</th>
                <th className="border border-black py-2 px-2 text-right">টাকা বাকি</th>
              </tr>
            </thead>
            <tbody>
              {data.transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="border border-black py-1.5 px-2 whitespace-nowrap">
                    {formatDate(tx.createdAt)}
                  </td>
                  <td className="border border-black py-1.5 px-2">
                    {tx.type === 'SALE' ? tx.brand : 'খালি সিলিন্ডার ফেরত / জমা'}
                    {tx.note ? ` (${tx.note})` : ''}
                  </td>
                  <td className="border border-black py-1.5 px-2 text-center">
                    {tx.type === 'SALE' ? `${toBn(tx.qtySold)} টি` : '-'}
                  </td>
                  <td className="border border-black py-1.5 px-2 text-center">
                    {toBn(tx.emptyReturned || 0)} টি
                  </td>
                  <td className="border border-black py-1.5 px-2 text-center font-bold">
                    {toBn(tx.balanceAfterEmpty ?? 0)} টি
                  </td>
                  <td className="border border-black py-1.5 px-2 text-right">
                    {tx.type === 'SALE' ? formatCurrency(tx.totalAmount) : '-'}
                  </td>
                  <td className="border border-black py-1.5 px-2 text-right">
                    {formatCurrency(tx.paidAmount || 0)}
                  </td>
                  <td className="border border-black py-1.5 px-2 text-right font-bold">
                    {formatCurrency(tx.balanceAfterDue ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-between items-end pt-14 text-xs">
            <div className="border-t border-black px-6 pt-1">কাস্টমারের স্বাক্ষর</div>
            <div className="border-t border-black px-6 pt-1">কর্তৃপক্ষের স্বাক্ষর</div>
          </div>
        </div>
      )}
    </div>
  );
}