import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getOwnerToken, ownerApi, setOwnerToken } from '../lib/api';

const PRESET_THINGS = [
    'Free Wi-Fi',
    'Swimming Pool',
    'Breakfast Included',
    'Free Parking',
    'Air Conditioning',
    'Spa & Wellness',
    'Airport Shuttle',
    'Restaurant & Bar',
    '24h Room Service',
    'Guided Local Tours',
];

const EMPTY_PKG = {
    title: '',
    price_lkr: '25000',
    duration: '1 Night / 2 Days',
    included_things: '',
    photo_url: '',
    description: '',
    is_active: true,
};

export default function OwnerDashboard() {
    const navigate = useNavigate();
    const [checkingAuth, setCheckingAuth] = useState(true);
    const [ownerUser, setOwnerUser] = useState(null);
    const [hotel, setHotel] = useState(null);
    const [amenities, setAmenities] = useState([]);
    const [customThing, setCustomThing] = useState('');
    const [savingThings, setSavingThings] = useState(false);

    const [pkgForm, setPkgForm] = useState(EMPTY_PKG);
    const [editingPkgId, setEditingPkgId] = useState(null);
    const [savingPkg, setSavingPkg] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [findingPhoto, setFindingPhoto] = useState(false);
    const [msg, setMsg] = useState({ type: '', text: '' });

    useEffect(() => {
        if (!getOwnerToken()) {
            navigate('/owner/login', { replace: true });
            return;
        }
        ownerApi.get('/auth/me')
            .then(({ data }) => {
                if (!data.authenticated || data.user?.role !== 'hotel_owner') {
                    setOwnerToken(null);
                    navigate('/owner/login', { replace: true });
                } else {
                    setOwnerUser(data.user);
                    setCheckingAuth(false);
                }
            })
            .catch(() => {
                setOwnerToken(null);
                navigate('/owner/login', { replace: true });
            });
    }, [navigate]);

    async function loadDashboard() {
        try {
            const { data } = await ownerApi.get('/owner/dashboard');
            setHotel(data.hotel || null);
            setAmenities(Array.isArray(data.hotel?.amenities) ? data.hotel.amenities : []);
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.error || 'Could not load owner dashboard.' });
        }
    }

    useEffect(() => {
        if (!checkingAuth) loadDashboard();
    }, [checkingAuth]);

    function toggleAmenity(label) {
        setAmenities((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]));
    }

    function addCustomThing(e) {
        e.preventDefault();
        const val = customThing.trim();
        if (!val) return;
        if (!amenities.includes(val)) {
            setAmenities((prev) => [...prev, val]);
        }
        setCustomThing('');
    }

    async function saveHotelThings() {
        setSavingThings(true);
        setMsg({ type: '', text: '' });
        try {
            const { data } = await ownerApi.put('/owner/hotel/things', { amenities });
            setHotel(data.hotel);
            setAmenities(data.hotel?.amenities || []);
            setMsg({ type: 'ok', text: 'Hotel facilities & things updated! Visitors can now see them on the map.' });
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.error || 'Failed to update hotel things.' });
        } finally {
            setSavingThings(false);
        }
    }

    async function handlePackagePhotoUpload(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        setMsg({ type: '', text: '' });
        try {
            const fd = new FormData();
            fd.append('photo', file);
            const { data } = await ownerApi.post('/owner/upload', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (data.ok && data.url) {
                setPkgForm((p) => ({ ...p, photo_url: data.url }));
                setMsg({ type: 'ok', text: 'Package photo uploaded! Click Save Package to attach it.' });
            }
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.message || 'Upload failed (max 5MB image).' });
        } finally {
            setUploadingPhoto(false);
            e.target.value = '';
        }
    }

    async function autoFindPackagePhoto() {
        const query = [pkgForm.title, hotel?.city, hotel?.name].filter(Boolean).join(' ').trim();
        if (query.length < 2) {
            setMsg({ type: 'err', text: 'Enter a package title first to search Wikipedia photos.' });
            return;
        }
        setFindingPhoto(true);
        setMsg({ type: '', text: '' });
        try {
            const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=5&prop=pageimages|extracts&pithumbsize=640&exintro=1&explaintext=1&exchars=200&format=json&origin=*`;
            const res = await fetch(url);
            const data = await res.json();
            const pages = data.query?.pages ? Object.values(data.query.pages).sort((a, b) => a.index - b.index) : [];
            const hit = pages.find((p) => p.thumbnail?.source);
            if (hit) {
                setPkgForm((p) => ({
                    ...p,
                    photo_url: hit.thumbnail.source,
                    description: p.description || hit.extract || '',
                }));
                setMsg({ type: 'ok', text: `Photo found from "${hit.title}".` });
            } else if (hotel?.photo_url) {
                setPkgForm((p) => ({ ...p, photo_url: hotel.photo_url }));
                setMsg({ type: 'ok', text: 'Used your hotel photo as package cover.' });
            } else {
                setMsg({ type: 'err', text: 'No Wikipedia photo found. Use Upload from PC or paste an image URL.' });
            }
        } catch {
            setMsg({ type: 'err', text: 'Could not reach Wikipedia image search.' });
        } finally {
            setFindingPhoto(false);
        }
    }

    async function handleSavePackage(e) {
        e.preventDefault();
        setSavingPkg(true);
        setMsg({ type: '', text: '' });
        try {
            const payload = {
                ...pkgForm,
                price_lkr: parseInt(pkgForm.price_lkr, 10) || 0,
            };
            if (editingPkgId) {
                await ownerApi.put(`/owner/packages/${editingPkgId}`, payload);
                setMsg({ type: 'ok', text: 'Package updated!' });
            } else {
                await ownerApi.post('/owner/packages', payload);
                setMsg({ type: 'ok', text: 'New package added to your hotel!' });
            }
            setPkgForm(EMPTY_PKG);
            setEditingPkgId(null);
            await loadDashboard();
        } catch (err) {
            const errs = err.response?.data?.errors;
            const firstErr = errs ? Object.values(errs).flat()[0] : null;
            setMsg({ type: 'err', text: firstErr || err.response?.data?.error || 'Could not save package.' });
        } finally {
            setSavingPkg(false);
        }
    }

    function startEditPkg(pkg) {
        setEditingPkgId(pkg.id);
        setPkgForm({
            title: pkg.title || '',
            price_lkr: String(pkg.price_lkr ?? 0),
            duration: pkg.duration || '',
            included_things: pkg.included_things || '',
            photo_url: pkg.photo_url || '',
            description: pkg.description || '',
            is_active: pkg.is_active !== false,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function deletePackage(pkg) {
        if (!window.confirm(`Delete package "${pkg.title}"?`)) return;
        try {
            await ownerApi.delete(`/owner/packages/${pkg.id}`);
            if (editingPkgId === pkg.id) {
                setEditingPkgId(null);
                setPkgForm(EMPTY_PKG);
            }
            setMsg({ type: 'ok', text: `Deleted "${pkg.title}".` });
            await loadDashboard();
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.error || 'Could not delete package.' });
        }
    }

    async function handleLogout() {
        try {
            await ownerApi.post('/logout');
        } catch {
            // ignore
        }
        setOwnerToken(null);
        navigate('/owner/login', { replace: true });
    }

    if (checkingAuth) {
        return (
            <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-600 font-semibold text-sm">
                <i className="fa-solid fa-spinner fa-spin mr-2 text-emerald-600" /> Verifying Hotel Owner session...
            </div>
        );
    }

    const packages = hotel?.packages || [];

    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            <header className="bg-emerald-950 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold">
                        <i className="fa-solid fa-hotel" />
                    </span>
                    <div>
                        <h1 className="text-sm sm:text-base font-extrabold leading-tight">
                            TravelMap Hotel Owner Portal
                        </h1>
                        <p className="text-[11px] text-emerald-300">
                            Owner: {ownerUser?.name} ({ownerUser?.email})
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        to="/"
                        className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-xs font-bold flex items-center gap-1.5"
                    >
                        <i className="fa-solid fa-map-location-dot" /> View Public Map
                    </Link>
                    <button
                        onClick={handleLogout}
                        className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                        <i className="fa-solid fa-right-from-bracket" /> Sign Out
                    </button>
                </div>
            </header>

            <main className="max-w-7xl w-full mx-auto p-4 space-y-4">
                {msg.text && (
                    <div
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                            msg.type === 'ok'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                        }`}
                    >
                        <i className={`fa-solid ${msg.type === 'ok' ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                        <span>{msg.text}</span>
                    </div>
                )}

                {!hotel ? (
                    <div className="bg-white rounded-2xl border border-amber-200 p-6 shadow-sm text-center space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xl">
                            <i className="fa-solid fa-link-slash" />
                        </div>
                        <h2 className="text-base font-extrabold text-slate-900">No Hotel Assigned to Your Account Yet</h2>
                        <p className="text-xs text-slate-600 max-w-md mx-auto">
                            Each hotel has one assigned owner. Please ask the <b>System Administrator</b> to assign your hotel in the Admin Dashboard under Hotels or Users & Owners.
                        </p>
                        <button
                            onClick={loadDashboard}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                            <i className="fa-solid fa-rotate mr-1" /> Check Again
                        </button>
                    </div>
                ) : (
                    <>
                        {/* ASSIGNED HOTEL BANNER */}
                        <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-4">
                            <div className="w-24 h-20 rounded-xl bg-amber-500 text-white flex items-center justify-center overflow-hidden shrink-0">
                                {hotel.photo_url ? (
                                    <img src={hotel.photo_url} alt={hotel.name} className="w-full h-full object-cover" />
                                ) : (
                                    <i className="fa-solid fa-bed text-2xl" />
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                        My Assigned Hotel
                                    </span>
                                    <span className="text-xs font-semibold text-slate-500">{hotel.category}</span>
                                </div>
                                <h2 className="text-lg font-extrabold text-slate-900 truncate mt-0.5">{hotel.name}</h2>
                                <p className="text-xs text-slate-600">
                                    <i className="fa-solid fa-location-dot text-amber-600 mr-1" />
                                    {hotel.city || 'Sri Lanka'} · {Number(hotel.lat).toFixed(4)}, {Number(hotel.lng).toFixed(4)}
                                    {hotel.price_lkr > 0 && ` · Base Room LKR ${Number(hotel.price_lkr).toLocaleString()}`}
                                </p>
                            </div>
                            <div className="text-right shrink-0">
                                <div className="text-xs font-bold text-slate-700">{packages.length} Packages</div>
                                <div className="text-[11px] text-slate-500">{amenities.length} Amenities / Things</div>
                                <div className="text-[10px] text-slate-400 mt-1">Only you (not Admin) manage packages</div>
                            </div>
                        </section>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* LEFT COLUMN: HOTEL THINGS + PACKAGE FORM */}
                            <div className="lg:col-span-5 space-y-4">
                                {/* HOTEL AMENITIES / THINGS */}
                                <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-extrabold text-slate-900">
                                            <i className="fa-solid fa-sparkles text-amber-500 mr-1.5" />
                                            Hotel Facilities & Things
                                        </h3>
                                        <span className="text-[11px] font-bold text-emerald-700">{amenities.length} selected</span>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        {PRESET_THINGS.map((item) => {
                                            const active = amenities.includes(item);
                                            return (
                                                <button
                                                    key={item}
                                                    type="button"
                                                    onClick={() => toggleAmenity(item)}
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                                                        active
                                                            ? 'bg-emerald-600 text-white border-emerald-700'
                                                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                    }`}
                                                >
                                                    {active ? '✓ ' : '+ '}
                                                    {item}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Custom things added by owner */}
                                    {amenities.filter((a) => !PRESET_THINGS.includes(a)).length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {amenities
                                                .filter((a) => !PRESET_THINGS.includes(a))
                                                .map((item) => (
                                                    <span
                                                        key={item}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
                                                    >
                                                        {item}
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleAmenity(item)}
                                                            className="text-indigo-500 hover:text-red-600 cursor-pointer"
                                                        >
                                                            ×
                                                        </button>
                                                    </span>
                                                ))}
                                        </div>
                                    )}

                                    <form onSubmit={addCustomThing} className="flex gap-2">
                                        <input
                                            type="text"
                                            value={customThing}
                                            onChange={(e) => setCustomThing(e.target.value)}
                                            placeholder="Add custom thing (e.g. Kayaking, Kids Zone)..."
                                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs outline-none focus:border-emerald-600"
                                        />
                                        <button
                                            type="submit"
                                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold cursor-pointer hover:bg-slate-900"
                                        >
                                            Add
                                        </button>
                                    </form>

                                    <button
                                        type="button"
                                        onClick={saveHotelThings}
                                        disabled={savingThings}
                                        className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                                    >
                                        {savingThings ? 'Saving...' : 'Save Hotel Things'}
                                    </button>
                                </section>

                                {/* PACKAGE FORM */}
                                <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="text-sm font-extrabold text-slate-900">
                                            <i className="fa-solid fa-gift text-blue-600 mr-1.5" />
                                            {editingPkgId ? 'Edit Hotel Package' : 'Add New Hotel Package'}
                                        </h3>
                                        {editingPkgId && (
                                            <button
                                                type="button"
                                                onClick={() => { setEditingPkgId(null); setPkgForm(EMPTY_PKG); }}
                                                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                                            >
                                                Cancel Edit
                                            </button>
                                        )}
                                    </div>

                                    <form onSubmit={handleSavePackage} className="space-y-3">
                                        <div>
                                            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                                                Package Title *
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                value={pkgForm.title}
                                                onChange={(e) => setPkgForm({ ...pkgForm, title: e.target.value })}
                                                placeholder="e.g. Weekend Family Escape"
                                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div>
                                                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                                                    Price (LKR) *
                                                </label>
                                                <input
                                                    type="number"
                                                    required
                                                    min="0"
                                                    value={pkgForm.price_lkr}
                                                    onChange={(e) => setPkgForm({ ...pkgForm, price_lkr: e.target.value })}
                                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                                                    Duration
                                                </label>
                                                <input
                                                    type="text"
                                                    value={pkgForm.duration}
                                                    onChange={(e) => setPkgForm({ ...pkgForm, duration: e.target.value })}
                                                    placeholder="e.g. 2 Nights / 3 Days"
                                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                                                Included Things / Perks
                                            </label>
                                            <input
                                                type="text"
                                                value={pkgForm.included_things}
                                                onChange={(e) => setPkgForm({ ...pkgForm, included_things: e.target.value })}
                                                placeholder="e.g. Breakfast, Spa Voucher, Temple Transport"
                                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                            />
                                        </div>

                                        <div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                                <label className="block text-[11px] font-bold uppercase text-slate-600">
                                                    Package Photo
                                                </label>
                                                <div className="flex items-center gap-1.5">
                                                    <label className="text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded-full cursor-pointer">
                                                        {uploadingPhoto ? 'Uploading...' : '📁 Upload from PC'}
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            onChange={handlePackagePhotoUpload}
                                                            disabled={uploadingPhoto}
                                                            className="hidden"
                                                        />
                                                    </label>
                                                    <button
                                                        type="button"
                                                        onClick={autoFindPackagePhoto}
                                                        disabled={findingPhoto}
                                                        className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full cursor-pointer"
                                                    >
                                                        {findingPhoto ? 'Finding...' : '✨ Auto-Find'}
                                                    </button>
                                                </div>
                                            </div>
                                            <input
                                                type="text"
                                                value={pkgForm.photo_url}
                                                onChange={(e) => setPkgForm({ ...pkgForm, photo_url: e.target.value })}
                                                placeholder="Paste URL, Upload from PC, or Auto-Find"
                                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                            />
                                            {pkgForm.photo_url && (
                                                <div className="mt-2 relative rounded-xl overflow-hidden border border-slate-200 h-28 bg-slate-100">
                                                    <img
                                                        src={pkgForm.photo_url}
                                                        alt="Package preview"
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                                                Description
                                            </label>
                                            <textarea
                                                rows={2}
                                                value={pkgForm.description}
                                                onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                                                placeholder="Short summary for travelers viewing this package..."
                                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm outline-none focus:border-blue-600"
                                            />
                                        </div>

                                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={pkgForm.is_active}
                                                onChange={(e) => setPkgForm({ ...pkgForm, is_active: e.target.checked })}
                                            />
                                            Visible to site visitors on the public map
                                        </label>

                                        <button
                                            type="submit"
                                            disabled={savingPkg}
                                            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer shadow"
                                        >
                                            {savingPkg ? 'Saving...' : editingPkgId ? 'Update Package' : 'Save Package to Hotel'}
                                        </button>
                                    </form>
                                </section>
                            </div>

                            {/* RIGHT COLUMN: PACKAGES LIST */}
                            <div className="lg:col-span-7">
                                <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="text-sm font-extrabold text-slate-900">
                                            <i className="fa-solid fa-boxes-stacked text-emerald-600 mr-1.5" />
                                            Your Hotel Packages ({packages.length})
                                        </h3>
                                    </div>

                                    {packages.length === 0 ? (
                                        <div className="py-12 text-center text-xs text-slate-400">
                                            No packages added yet. Use the form on the left to add packages to {hotel.name}.
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {packages.map((pkg) => (
                                                <div
                                                    key={pkg.id}
                                                    className="flex flex-col sm:flex-row gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
                                                >
                                                    <div className="w-full sm:w-28 h-24 rounded-lg bg-slate-200 overflow-hidden shrink-0 flex items-center justify-center text-slate-400">
                                                        {pkg.photo_url ? (
                                                            <img src={pkg.photo_url} alt={pkg.title} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <i className="fa-solid fa-gift text-xl" />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="text-sm font-extrabold text-slate-900">{pkg.title}</span>
                                                            <span
                                                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                                    pkg.is_active
                                                                        ? 'bg-emerald-100 text-emerald-700'
                                                                        : 'bg-slate-200 text-slate-600'
                                                                }`}
                                                            >
                                                                {pkg.is_active ? 'Visible' : 'Hidden'}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs font-bold text-amber-700 mt-0.5">
                                                            LKR {Number(pkg.price_lkr).toLocaleString()}
                                                            {pkg.duration && <span className="text-slate-500 font-semibold"> · {pkg.duration}</span>}
                                                        </div>
                                                        {pkg.included_things && (
                                                            <div className="text-[11px] text-emerald-800 font-semibold mt-1">
                                                                <i className="fa-solid fa-check-double mr-1" />
                                                                {pkg.included_things}
                                                            </div>
                                                        )}
                                                        {pkg.description && (
                                                            <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{pkg.description}</p>
                                                        )}
                                                    </div>
                                                    <div className="flex sm:flex-col gap-1.5 shrink-0 justify-end">
                                                        <button
                                                            type="button"
                                                            onClick={() => startEditPkg(pkg)}
                                                            className="px-3 py-1.5 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 text-xs font-bold cursor-pointer"
                                                        >
                                                            <i className="fa-solid fa-pen mr-1" /> Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => deletePackage(pkg)}
                                                            className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold cursor-pointer"
                                                        >
                                                            <i className="fa-solid fa-trash mr-1" /> Delete
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
