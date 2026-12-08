import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { api, getAdminToken, setAdminToken } from '../lib/api';

const EMPTY_HOTEL = {
    owner_id: '',
    name: '',
    category: 'Hotel',
    city: '',
    lat: '7.290600',
    lng: '80.633700',
    price_lkr: '25000',
    photo_url: '',
    description: '',
};

const EMPTY_SPOT = {
    name: '',
    category: 'Attraction',
    lat: '7.293600',
    lng: '80.641300',
    photo_url: '',
    description: '',
};

const EMPTY_USER = {
    name: '',
    email: '',
    password: '',
    role: 'hotel_owner',
    phone: '',
    is_active: true,
    hotel_id: '',
};

export default function AdminDashboard() {
    const navigate = useNavigate();
    const mapContainerRef = useRef(null);
    const mapRef = useRef(null);
    const pickerMarkerRef = useRef(null);
    const savedLayerRef = useRef(null);

    const [checkingAuth, setCheckingAuth] = useState(true);
    const [adminUser, setAdminUser] = useState(null);
    const [tab, setTab] = useState('hotels');
    const [hotels, setHotels] = useState([]);
    const [spots, setSpots] = useState([]);
    const [users, setUsers] = useState([]);
    const [userFilter, setUserFilter] = useState('all');
    const [editingId, setEditingId] = useState(null);
    const [editingUserId, setEditingUserId] = useState(null);
    const [form, setForm] = useState(EMPTY_HOTEL);
    const [userForm, setUserForm] = useState(EMPTY_USER);
    const [saving, setSaving] = useState(false);
    const [findingPhoto, setFindingPhoto] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [msg, setMsg] = useState({ type: '', text: '' });
    const [placeQuery, setPlaceQuery] = useState('');
    const [searchResults, setSearchResults] = useState([]);

    useEffect(() => {
        if (!getAdminToken()) {
            navigate('/admin/login', { replace: true });
            return;
        }
        api.get('/auth/me')
            .then(({ data }) => {
                if (!data.authenticated || !data.user?.is_admin) {
                    setAdminToken(null);
                    navigate('/admin/login', { replace: true });
                } else {
                    setAdminUser(data.user);
                    setCheckingAuth(false);
                }
            })
            .catch(() => {
                setAdminToken(null);
                navigate('/admin/login', { replace: true });
            });
    }, [navigate]);

    async function loadAll() {
        try {
            const [pubRes, usersRes] = await Promise.all([
                api.get('/hotels'),
                api.get('/admin/users'),
            ]);
            setHotels(pubRes.data.hotels || []);
            setSpots(pubRes.data.spots || []);
            setUsers(usersRes.data.users || []);
        } catch {
            setMsg({ type: 'err', text: 'Could not reach Laravel API backend.' });
        }
    }

    useEffect(() => {
        if (!checkingAuth) loadAll();
    }, [checkingAuth]);

    useEffect(() => {
        if (checkingAuth || !mapContainerRef.current || mapRef.current) return;

        const map = L.map(mapContainerRef.current).setView([7.2906, 80.6337], 8);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap',
            maxZoom: 19,
        }).addTo(map);

        const savedLayer = L.layerGroup().addTo(map);
        savedLayerRef.current = savedLayer;

        const pickMarker = L.marker([7.2906, 80.6337], {
            draggable: true,
            icon: L.divIcon({
                html: '<div class="pin pinB"><i class="fa-solid fa-crosshairs"></i></div>',
                className: '',
                iconSize: [32, 32],
                iconAnchor: [16, 16],
            }),
        }).addTo(map);
        pickerMarkerRef.current = pickMarker;

        pickMarker.on('dragend', (ev) => {
            const ll = ev.target.getLatLng();
            setForm((prev) => ({
                ...prev,
                lat: ll.lat.toFixed(6),
                lng: ll.lng.toFixed(6),
            }));
        });

        map.on('click', (e) => {
            const { lat, lng } = e.latlng;
            pickMarker.setLatLng([lat, lng]);
            setForm((prev) => ({
                ...prev,
                lat: lat.toFixed(6),
                lng: lng.toFixed(6),
            }));
        });

        mapRef.current = map;

        return () => {
            map.remove();
            mapRef.current = null;
        };
    }, [checkingAuth]);

    useEffect(() => {
        const layer = savedLayerRef.current;
        if (!layer) return;
        layer.clearLayers();

        hotels.forEach((h) => {
            L.marker([h.lat, h.lng], {
                icon: L.divIcon({
                    html: '<div class="hPin"><i class="fa-solid fa-hotel"></i></div>',
                    className: '',
                    iconSize: [36, 36],
                    iconAnchor: [18, 18],
                }),
            })
                .bindTooltip(`<b>🏨 ${h.name}</b> (${h.city || 'Hotel'})`)
                .addTo(layer);
        });

        spots.forEach((s) => {
            L.marker([s.lat, s.lng], {
                icon: L.divIcon({
                    html: '<div class="tPin"><i class="fa-solid fa-camera"></i></div>',
                    className: '',
                    iconSize: [30, 30],
                    iconAnchor: [15, 15],
                }),
            })
                .bindTooltip(`<b>📍 ${s.name}</b>`)
                .addTo(layer);
        });
    }, [hotels, spots]);

    function switchTab(nextTab) {
        setTab(nextTab);
        setEditingId(null);
        setEditingUserId(null);
        if (nextTab === 'hotels') setForm(EMPTY_HOTEL);
        else if (nextTab === 'spots') setForm(EMPTY_SPOT);
        else setUserForm(EMPTY_USER);
        setMsg({ type: '', text: '' });
        if (nextTab !== 'users') {
            setTimeout(() => mapRef.current?.invalidateSize(), 60);
        }
    }

    function movePicker(lat, lng, zoom = 14) {
        if (pickerMarkerRef.current && mapRef.current) {
            pickerMarkerRef.current.setLatLng([lat, lng]);
            mapRef.current.setView([lat, lng], zoom);
        }
    }

    async function handlePlaceSearch(e) {
        e.preventDefault();
        if (placeQuery.trim().length < 2) return;
        try {
            const res = await fetch(
                `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(placeQuery.trim())}&count=5&language=en&format=json`
            );
            const dat = await res.json();
            setSearchResults(dat.results || []);
        } catch {
            setSearchResults([]);
        }
    }

    function pickSearchResult(item) {
        setSearchResults([]);
        setPlaceQuery(item.name);
        setForm((prev) => ({
            ...prev,
            lat: Number(item.latitude).toFixed(6),
            lng: Number(item.longitude).toFixed(6),
            city: tab === 'hotels' && !prev.city ? item.name : prev.city,
        }));
        movePicker(item.latitude, item.longitude, 14);
    }

    async function handleSubmit(e) {
        e.preventDefault();
        setSaving(true);
        setMsg({ type: '', text: '' });

        const endpointBase = tab === 'hotels' ? '/admin/hotels' : '/admin/spots';
        const payload = {
            ...form,
            owner_id: tab === 'hotels' ? (form.owner_id ? parseInt(form.owner_id, 10) : null) : undefined,
            lat: parseFloat(form.lat),
            lng: parseFloat(form.lng),
            price_lkr: tab === 'hotels' ? parseInt(form.price_lkr || '0', 10) : undefined,
        };

        try {
            if (editingId) {
                await api.put(`${endpointBase}/${editingId}`, payload);
                setMsg({ type: 'ok', text: 'Updated successfully in MySQL (hotel_trvl)!' });
            } else {
                await api.post(endpointBase, payload);
                setMsg({ type: 'ok', text: 'Saved successfully to MySQL (hotel_trvl)!' });
            }
            setEditingId(null);
            setForm(tab === 'hotels' ? EMPTY_HOTEL : EMPTY_SPOT);
            await loadAll();
        } catch (err) {
            if (err.response?.status === 401) {
                setAdminToken(null);
                navigate('/admin/login', { replace: true });
                return;
            }
            setMsg({ type: 'err', text: err.response?.data?.message || err.response?.data?.error || 'Failed to save.' });
        } finally {
            setSaving(false);
        }
    }

    function startEdit(item) {
        setEditingId(item.id);
        setMsg({ type: '', text: '' });
        if (tab === 'hotels') {
            setForm({
                owner_id: item.owner_id ? String(item.owner_id) : '',
                name: item.name || '',
                category: item.category || 'Hotel',
                city: item.city || '',
                lat: String(item.lat),
                lng: String(item.lng),
                price_lkr: String(item.price_lkr ?? 0),
                photo_url: item.photo_url || '',
                description: item.description || '',
            });
        } else {
            setForm({
                name: item.name || '',
                category: item.category || 'Attraction',
                lat: String(item.lat),
                lng: String(item.lng),
                photo_url: item.photo_url || '',
                description: item.description || '',
            });
        }
        movePicker(item.lat, item.lng, 14);
    }

    async function handleDelete(id) {
        if (!window.confirm('Delete this entry permanently from hotel_trvl?')) return;
        const endpointBase = tab === 'hotels' ? '/admin/hotels' : '/admin/spots';
        try {
            await api.delete(`${endpointBase}/${id}`);
            if (editingId === id) {
                setEditingId(null);
                setForm(tab === 'hotels' ? EMPTY_HOTEL : EMPTY_SPOT);
            }
            await loadAll();
            setMsg({ type: 'ok', text: 'Deleted from database.' });
        } catch {
            setMsg({ type: 'err', text: 'Delete failed.' });
        }
    }

    async function handleLogout() {
        await api.post('/admin/logout').catch(() => {});
        setAdminToken(null);
        navigate('/admin/login', { replace: true });
    }

    async function handleUserSubmit(e) {
        e.preventDefault();
        setSaving(true);
        setMsg({ type: '', text: '' });

        const payload = {
            name: userForm.name,
            email: userForm.email,
            role: userForm.role,
            phone: userForm.phone || null,
            is_active: !!userForm.is_active,
            hotel_id: userForm.role === 'hotel_owner' && userForm.hotel_id ? parseInt(userForm.hotel_id, 10) : null,
        };
        if (userForm.password.trim()) {
            payload.password = userForm.password;
        }

        try {
            if (editingUserId) {
                await api.put(`/admin/users/${editingUserId}`, payload);
                setMsg({ type: 'ok', text: 'User account updated!' });
            } else {
                await api.post('/admin/users', payload);
                setMsg({ type: 'ok', text: 'New user account created!' });
            }
            setEditingUserId(null);
            setUserForm(EMPTY_USER);
            await loadAll();
        } catch (err) {
            const errs = err.response?.data?.errors;
            const firstErr = errs ? Object.values(errs).flat()[0] : null;
            setMsg({ type: 'err', text: firstErr || err.response?.data?.error || 'Could not save user.' });
        } finally {
            setSaving(false);
        }
    }

    function startEditUser(u) {
        setEditingUserId(u.id);
        setMsg({ type: '', text: '' });
        setUserForm({
            name: u.name || '',
            email: u.email || '',
            password: '',
            role: u.role || 'user',
            phone: u.phone || '',
            is_active: u.is_active !== false,
            hotel_id: u.hotel?.id ? String(u.hotel.id) : '',
        });
    }

    async function handleDeleteUser(u) {
        if (!window.confirm(`Delete account "${u.name}" (${u.email})?`)) return;
        try {
            await api.delete(`/admin/users/${u.id}`);
            if (editingUserId === u.id) {
                setEditingUserId(null);
                setUserForm(EMPTY_USER);
            }
            await loadAll();
            setMsg({ type: 'ok', text: `Deleted account ${u.email}.` });
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.error || 'Could not delete user.' });
        }
    }

    async function autoFindPhoto() {
        const queryName = form.name.trim() || form.city?.trim() || '';
        const lat = parseFloat(form.lat);
        const lng = parseFloat(form.lng);
        setFindingPhoto(true);
        setMsg({ type: '', text: '' });

        try {
            let foundUrl = '';
            let foundDesc = '';

            // 1. Search Wikipedia articles by place name
            if (queryName.length >= 2) {
                const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(queryName)}&gsrlimit=5&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=640&exintro=1&explaintext=1&exchars=220&format=json&origin=*`;
                const res = await fetch(url);
                const data = await res.json();
                const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
                for (const p of pages) {
                    if (p?.thumbnail?.source) {
                        foundUrl = p.thumbnail.source;
                        foundDesc = p.extract || '';
                        break;
                    }
                }
            }

            // 2. Fallback: geosearch near coordinates
            if (!foundUrl && !Number.isNaN(lat) && !Number.isNaN(lng)) {
                const geoUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=8&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=640&exintro=1&explaintext=1&exchars=220&format=json&origin=*`;
                const res = await fetch(geoUrl);
                const data = await res.json();
                const pages = Object.values(data?.query?.pages || {});
                for (const p of pages) {
                    if (p?.thumbnail?.source) {
                        foundUrl = p.thumbnail.source;
                        foundDesc = p.extract || '';
                        break;
                    }
                }
            }

            if (foundUrl) {
                setForm((prev) => ({
                    ...prev,
                    photo_url: foundUrl,
                    description: prev.description.trim() ? prev.description : foundDesc.replace(/\s+/g, ' ').trim(),
                }));
                setMsg({ type: 'ok', text: 'Photo found automatically! Click Save / Update to store it.' });
            } else {
                setMsg({ type: 'err', text: 'No Wikipedia photo found for this name. Try Upload Photo or paste an image URL.' });
            }
        } catch {
            setMsg({ type: 'err', text: 'Could not search Wikipedia right now.' });
        } finally {
            setFindingPhoto(false);
        }
    }

    async function handlePhotoUpload(e) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        setMsg({ type: '', text: '' });

        const fd = new FormData();
        fd.append('photo', file);

        try {
            const { data } = await api.post('/admin/upload', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (data.ok && data.url) {
                setForm((prev) => ({ ...prev, photo_url: data.url }));
                setMsg({ type: 'ok', text: 'Photo uploaded! Click Save / Update to store it.' });
            }
        } catch (err) {
            setMsg({ type: 'err', text: err.response?.data?.message || 'Image upload failed (max 5 MB).' });
        } finally {
            setUploadingPhoto(false);
            e.target.value = '';
        }
    }

    if (checkingAuth) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white gap-3">
                <i className="fa-solid fa-spinner fa-spin text-xl text-amber-400" />
                <span className="font-semibold">Verifying Admin Token...</span>
            </div>
        );
    }

    const activeItems = tab === 'hotels' ? hotels : spots;
    const hotelOwners = users.filter((u) => u.role === 'hotel_owner');
    const filteredUsers = userFilter === 'all' ? users : users.filter((u) => u.role === userFilter);

    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            <header className="bg-slate-900 text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold">
                        <i className="fa-solid fa-user-shield" />
                    </div>
                    <div>
                        <div className="font-extrabold text-sm sm:text-base">TravelMap Admin Dashboard</div>
                        <div className="text-xs text-slate-400">
                            {adminUser?.email} · API Token Active · MySQL: <span className="text-emerald-400 font-semibold">hotel_trvl</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Link
                        to="/owner/login"
                        className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-xs font-bold flex items-center gap-1.5 border border-emerald-700"
                    >
                        <i className="fa-solid fa-hotel text-amber-300" /> Owner Portal
                    </Link>
                    <Link
                        to="/"
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 border border-slate-700"
                    >
                        <i className="fa-solid fa-globe text-sky-400" /> View Public Website
                    </Link>
                    <button
                        onClick={handleLogout}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                        <i className="fa-solid fa-right-from-bracket" /> Logout
                    </button>
                </div>
            </header>

            <main className="max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
                <div className="lg:col-span-6 flex flex-col gap-4">
                    <div className="flex gap-1.5 bg-white p-1.5 rounded-xl shadow-sm border border-slate-200">
                        <button
                            onClick={() => switchTab('hotels')}
                            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                tab === 'hotels' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            <i className="fa-solid fa-hotel" /> Hotels ({hotels.length})
                        </button>
                        <button
                            onClick={() => switchTab('spots')}
                            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                tab === 'spots' ? 'bg-violet-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            <i className="fa-solid fa-landmark" /> Spots ({spots.length})
                        </button>
                        <button
                            onClick={() => switchTab('users')}
                            className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                                tab === 'users' ? 'bg-blue-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            <i className="fa-solid fa-users-gear" /> Owners & Users ({users.length})
                        </button>
                    </div>

                    {tab === 'users' ? (
                        <>
                            <form onSubmit={handleUserSubmit} className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h2 className="font-extrabold text-slate-800 text-sm sm:text-base">
                                        {editingUserId ? 'Edit Account' : 'Create Hotel Owner / Site User'}
                                    </h2>
                                    {editingUserId && (
                                        <button
                                            type="button"
                                            onClick={() => { setEditingUserId(null); setUserForm(EMPTY_USER); }}
                                            className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                                        >
                                            Cancel Edit
                                        </button>
                                    )}
                                </div>

                                {msg.text && (
                                    <div
                                        className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                                            msg.type === 'ok'
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                                : 'bg-red-50 border-red-200 text-red-700'
                                        }`}
                                    >
                                        {msg.text}
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Full Name *</label>
                                        <input
                                            type="text"
                                            required
                                            value={userForm.name}
                                            onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                            placeholder="e.g. Nimal Jayasinghe"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Role *</label>
                                        <select
                                            value={userForm.role}
                                            onChange={(e) => setUserForm({ ...userForm, role: e.target.value, hotel_id: e.target.value === 'hotel_owner' ? userForm.hotel_id : '' })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:border-blue-600 outline-none"
                                        >
                                            <option value="hotel_owner">Hotel Owner (1 Hotel)</option>
                                            <option value="user">Site User / Visitor</option>
                                            <option value="admin">System Admin</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Email *</label>
                                        <input
                                            type="email"
                                            required
                                            value={userForm.email}
                                            onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                            placeholder="owner@hotel.lk"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                            Password {editingUserId ? '(blank = keep current)' : '*'}
                                        </label>
                                        <input
                                            type="password"
                                            required={!editingUserId}
                                            minLength={6}
                                            value={userForm.password}
                                            onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                            placeholder="Minimum 6 characters"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Phone</label>
                                        <input
                                            type="text"
                                            value={userForm.phone}
                                            onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                            placeholder="+94 77 123 4567"
                                        />
                                    </div>
                                    {userForm.role === 'hotel_owner' && (
                                        <div>
                                            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                                Assigned Hotel (1 per Owner)
                                            </label>
                                            <select
                                                value={userForm.hotel_id}
                                                onChange={(e) => setUserForm({ ...userForm, hotel_id: e.target.value })}
                                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:border-blue-600 outline-none"
                                            >
                                                <option value="">— Unassigned —</option>
                                                {hotels.map((h) => {
                                                    const takenByOther = h.owner_id && Number(h.owner_id) !== Number(editingUserId);
                                                    return (
                                                        <option key={h.id} value={h.id} disabled={Boolean(takenByOther)}>
                                                            {h.name}{h.city ? ` (${h.city})` : ''}{takenByOther ? ` — Owned by ${h.owner?.name || 'another'}` : ''}
                                                        </option>
                                                    );
                                                })}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={userForm.is_active}
                                        onChange={(e) => setUserForm({ ...userForm, is_active: e.target.checked })}
                                    />
                                    Account active (can sign in)
                                </label>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer"
                                >
                                    <i className="fa-solid fa-user-check" />
                                    <span>{saving ? 'Saving...' : editingUserId ? 'Update User Account' : 'Create Account'}</span>
                                </button>
                            </form>

                            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-2.5 max-h-96 overflow-y-auto">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold uppercase text-slate-500">
                                        Accounts ({filteredUsers.length})
                                    </span>
                                    <div className="flex gap-1">
                                        {[
                                            ['all', 'All'],
                                            ['hotel_owner', 'Owners'],
                                            ['user', 'Visitors'],
                                            ['admin', 'Admins'],
                                        ].map(([k, lbl]) => (
                                            <button
                                                key={k}
                                                type="button"
                                                onClick={() => setUserFilter(k)}
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                                                    userFilter === k ? 'bg-slate-800 text-white border-slate-800' : 'bg-slate-50 text-slate-600 border-slate-200'
                                                }`}
                                            >
                                                {lbl}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {filteredUsers.map((u) => (
                                    <div
                                        key={u.id}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-sm font-bold text-slate-800 truncate">{u.name}</span>
                                                <span
                                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                        u.role === 'admin'
                                                            ? 'bg-amber-100 text-amber-800'
                                                            : u.role === 'hotel_owner'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-sky-100 text-sky-800'
                                                    }`}
                                                >
                                                    {u.role === 'hotel_owner' ? 'Hotel Owner' : u.role === 'admin' ? 'Admin' : 'Site Visitor'}
                                                </span>
                                                {!u.is_active && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                                                        Inactive
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-500 truncate">
                                                {u.email}{u.phone ? ` · ${u.phone}` : ''}
                                            </div>
                                            {u.role === 'hotel_owner' && (
                                                <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                                                    <i className="fa-solid fa-hotel mr-1" />
                                                    {u.hotel ? `Hotel: ${u.hotel.name}` : 'No hotel assigned yet'}
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => startEditUser(u)}
                                                className="px-2.5 py-1.5 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 text-xs font-bold cursor-pointer"
                                            >
                                                <i className="fa-solid fa-pen" /> Edit
                                            </button>
                                            {u.id !== adminUser?.id && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteUser(u)}
                                                    className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 text-xs font-bold cursor-pointer"
                                                >
                                                    <i className="fa-solid fa-trash" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    ) : (
                    <>
                    <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-extrabold text-slate-800 text-sm sm:text-base">
                                {editingId ? 'Edit' : 'Add New'} {tab === 'hotels' ? 'Hotel / Accommodation' : 'Tourist Destination'}
                            </h2>
                            {editingId && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingId(null);
                                        setForm(tab === 'hotels' ? EMPTY_HOTEL : EMPTY_SPOT);
                                    }}
                                    className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                                >
                                    Cancel Edit
                                </button>
                            )}
                        </div>

                        {msg.text && (
                            <div
                                className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                                    msg.type === 'ok'
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                        : 'bg-red-50 border-red-200 text-red-700'
                                }`}
                            >
                                {msg.text}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Name *</label>
                                <input
                                    type="text"
                                    required
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                    placeholder={tab === 'hotels' ? 'e.g. Grand Kandyan Hotel' : 'e.g. Nine Arch Bridge'}
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Category</label>
                                <select
                                    value={form.category}
                                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:border-blue-600 outline-none"
                                >
                                    {tab === 'hotels' ? (
                                        <>
                                            <option value="Hotel">Hotel</option>
                                            <option value="Luxury Resort">Luxury Resort</option>
                                            <option value="Boutique Hotel">Boutique Hotel</option>
                                            <option value="Eco Resort">Eco Resort</option>
                                            <option value="Guest House">Guest House</option>
                                            <option value="Villa">Villa</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value="Attraction">Attraction</option>
                                            <option value="Heritage">Heritage Site</option>
                                            <option value="Temple">Temple</option>
                                            <option value="Waterfall">Waterfall / Nature</option>
                                            <option value="Beach">Beach</option>
                                            <option value="Viewpoint">Viewpoint</option>
                                            <option value="Garden">Botanical Garden</option>
                                            <option value="Education Center">University</option>
                                        </>
                                    )}
                                </select>
                            </div>

                            {tab === 'hotels' && (
                                <>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">City / Area</label>
                                        <input
                                            type="text"
                                            value={form.city}
                                            onChange={(e) => setForm({ ...form, city: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                            placeholder="e.g. Kandy"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Price / Night (LKR)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            value={form.price_lkr}
                                            onChange={(e) => setForm({ ...form, price_lkr: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                        />
                                    </div>
                                    <div className="sm:col-span-2">
                                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                            Hotel Owner (1 Owner per Hotel · Owner manages packages)
                                        </label>
                                        <select
                                            value={form.owner_id}
                                            onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:border-blue-600 outline-none"
                                        >
                                            <option value="">— No Owner Assigned —</option>
                                            {hotelOwners.map((owner) => {
                                                const otherHotel = owner.hotel && Number(owner.hotel.id) !== Number(editingId);
                                                return (
                                                    <option key={owner.id} value={owner.id} disabled={Boolean(otherHotel)}>
                                                        {owner.name} ({owner.email}){otherHotel ? ` — Assigned to ${owner.hotel.name}` : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>
                                    </div>
                                </>
                            )}

                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Latitude * (click map)</label>
                                <input
                                    type="number"
                                    step="any"
                                    required
                                    value={form.lat}
                                    onChange={(e) => setForm({ ...form, lat: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-amber-50/40 focus:border-blue-600 outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Longitude * (click map)</label>
                                <input
                                    type="number"
                                    step="any"
                                    required
                                    value={form.lng}
                                    onChange={(e) => setForm({ ...form, lng: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-amber-50/40 focus:border-blue-600 outline-none"
                                />
                            </div>

                            <div className="sm:col-span-2 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <label className="block text-[11px] font-bold uppercase text-slate-500">Photo URL</label>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={autoFindPhoto}
                                            disabled={findingPhoto}
                                            className="px-2.5 py-1 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                        >
                                            <i className={`fa-solid ${findingPhoto ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}`} />
                                            {findingPhoto ? 'Searching...' : 'Auto-Find Photo'}
                                        </button>
                                        <label className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                                            <i className={`fa-solid ${uploadingPhoto ? 'fa-spinner fa-spin' : 'fa-upload'}`} />
                                            <span>{uploadingPhoto ? 'Uploading...' : 'Upload from PC'}</span>
                                            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                                        </label>
                                    </div>
                                </div>
                                <input
                                    type="url"
                                    value={form.photo_url}
                                    onChange={(e) => setForm({ ...form, photo_url: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                    placeholder="Paste image link, click Auto-Find Photo, or Upload from PC"
                                />
                                {form.photo_url && (
                                    <div className="relative h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                                        <img
                                            src={form.photo_url}
                                            alt="Preview"
                                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                            className="w-full h-full object-cover"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setForm({ ...form, photo_url: '' })}
                                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white text-xs flex items-center justify-center hover:bg-red-600 cursor-pointer"
                                            title="Clear photo"
                                        >
                                            <i className="fa-solid fa-xmark" />
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Description</label>
                                <textarea
                                    rows={2}
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-blue-600 outline-none"
                                    placeholder="Short details shown to travelers..."
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={saving}
                            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer"
                        >
                            <i className="fa-solid fa-floppy-disk" />
                            <span>{saving ? 'Saving...' : editingId ? 'Update Record' : 'Save to Database'}</span>
                        </button>
                    </form>

                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-2 max-h-80 overflow-y-auto">
                        <div className="text-xs font-extrabold uppercase text-slate-500">
                            Saved {tab === 'hotels' ? 'Hotels' : 'Tourist Spots'} ({activeItems.length})
                        </div>
                        {activeItems.map((item) => (
                            <div
                                key={item.id}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300"
                            >
                                <div className="min-w-0">
                                    <div className="text-sm font-bold text-slate-800 truncate">{item.name}</div>
                                    <div className="text-xs text-slate-500">
                                        {tab === 'hotels' ? `${item.city || item.category} · LKR ${Number(item.price_lkr || 0).toLocaleString()}` : item.category}
                                        {' · '}
                                        {Number(item.lat).toFixed(4)}, {Number(item.lng).toFixed(4)}
                                    </div>
                                    {tab === 'hotels' && (
                                        <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                                            {item.owner ? `Owner: ${item.owner.name}` : 'No owner assigned'}
                                            {Array.isArray(item.packages) && item.packages.length > 0 ? ` · ${item.packages.length} package(s)` : ''}
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        onClick={() => startEdit(item)}
                                        className="px-2.5 py-1.5 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 text-xs font-bold cursor-pointer"
                                    >
                                        <i className="fa-solid fa-pen" /> Edit
                                    </button>
                                    <button
                                        onClick={() => handleDelete(item.id)}
                                        className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 hover:bg-red-200 text-xs font-bold cursor-pointer"
                                    >
                                        <i className="fa-solid fa-trash" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                    </>
                    )}
                </div>

                {tab === 'users' && (
                    <div className="lg:col-span-6 bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                            <i className="fa-solid fa-shield-halved text-blue-600" />
                            System Roles Overview (3 Roles)
                        </h3>
                        <div className="space-y-3 text-xs text-slate-600">
                            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                                <div className="font-extrabold text-amber-900 text-sm mb-1">1. System Admin (`/admin/login`)</div>
                                <p>Creates and manages Hotels (assigning 1 Owner per Hotel), Tourist Spots, Hotel Owner accounts, and Site User accounts. Admins do <b>not</b> add or modify hotel packages.</p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                <div className="font-extrabold text-emerald-900 text-sm mb-1">2. Hotel Owner (`/owner/login`)</div>
                                <p>Logs into their dedicated Hotel Owner Portal to manage packages (rates, duration, included items, photos) and amenities/things strictly for their own assigned hotel.</p>
                            </div>
                            <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200">
                                <div className="font-extrabold text-sky-900 text-sm mb-1">3. Site User / Visitor (`/` & `/login`)</div>
                                <p>Explores hotels, tourist spots, routes, hotel amenities, and packages freely on the public map, and can optionally register or sign in.</p>
                            </div>
                        </div>
                    </div>
                )}

                <div className={`lg:col-span-6 bg-white rounded-2xl p-3 sm:p-4 shadow-sm border border-slate-200 flex-col gap-3 min-h-[450px] ${tab === 'users' ? 'hidden' : 'flex'}`}>
                    <div className="flex flex-col gap-2">
                        <div className="text-xs font-extrabold uppercase text-slate-600">
                            <i className="fa-solid fa-map-pin text-red-500" /> Click or drag crosshair on map to pick coordinates
                        </div>
                        <form onSubmit={handlePlaceSearch} className="relative flex gap-2">
                            <input
                                type="text"
                                value={placeQuery}
                                onChange={(e) => setPlaceQuery(e.target.value)}
                                placeholder="Jump map to city/town (e.g. Ella, Sigiriya, Trincomalee)..."
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs sm:text-sm outline-none focus:border-blue-600"
                            />
                            <button
                                type="submit"
                                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold cursor-pointer hover:bg-slate-900"
                            >
                                Find
                            </button>
                            {searchResults.length > 0 && (
                                <div className="absolute left-0 right-16 top-10 bg-white rounded-xl shadow-xl border border-slate-200 z-[1000] max-h-48 overflow-y-auto">
                                    {searchResults.map((r) => (
                                        <button
                                            key={r.id}
                                            type="button"
                                            onClick={() => pickSearchResult(r)}
                                            className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 border-b border-slate-100 cursor-pointer"
                                        >
                                            <span className="font-bold text-slate-800">{r.name}</span>{' '}
                                            <span className="text-slate-500">{[r.admin1, r.country].filter(Boolean).join(', ')}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </form>
                    </div>

                    <div ref={mapContainerRef} className="w-full flex-1 min-h-[380px] rounded-xl overflow-hidden border border-slate-200" />
                </div>
            </main>
        </div>
    );
}
