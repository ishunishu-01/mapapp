import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getVisitorToken, setVisitorToken, visitorApi } from '../lib/api';

export default function VisitorAuth() {
    const navigate = useNavigate();
    const [mode, setMode] = useState('login'); // 'login' | 'register'
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!getVisitorToken()) return;
        visitorApi.get('/auth/me')
            .then(({ data }) => {
                if (data.authenticated && data.user?.role === 'user') {
                    navigate('/', { replace: true });
                } else {
                    setVisitorToken(null);
                }
            })
            .catch(() => setVisitorToken(null));
    }, [navigate]);

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const endpoint = mode === 'register' ? '/user/register' : '/user/login';
            const payload = mode === 'register'
                ? { name, email, password, phone }
                : { email, password };
            const { data } = await visitorApi.post(endpoint, payload);
            if (data.ok && data.token) {
                setVisitorToken(data.token);
                navigate('/', { replace: true });
            }
        } catch (err) {
            const errs = err.response?.data?.errors;
            const firstErr = errs ? Object.values(errs).flat()[0] : null;
            setError(firstErr || err.response?.data?.error || 'Authentication failed.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-sky-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
                <div className="bg-blue-700 px-6 py-6 text-white flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white text-blue-700 flex items-center justify-center text-xl shadow">
                        <i className="fa-solid fa-compass" />
                    </div>
                    <div>
                        <h1 className="text-lg font-extrabold tracking-tight">Traveler / Visitor Account</h1>
                        <p className="text-xs text-blue-100">Optional sign in or register for Sri Lanka TravelMap</p>
                    </div>
                </div>

                <div className="px-6 pt-4 flex gap-2">
                    <button
                        type="button"
                        onClick={() => { setMode('login'); setError(''); }}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                            mode === 'login' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        onClick={() => { setMode('register'); setError(''); }}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                            mode === 'register' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                    >
                        Create Visitor Account
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3 py-2.5 rounded-xl flex items-center gap-2">
                            <i className="fa-solid fa-circle-exclamation" />
                            <span>{error}</span>
                        </div>
                    )}

                    {mode === 'register' && (
                        <>
                            <div>
                                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Full Name</label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-600 outline-none text-sm"
                                    placeholder="e.g. Kasun Perera"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Phone (optional)</label>
                                <input
                                    type="text"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-600 outline-none text-sm"
                                    placeholder="+94 77 000 0000"
                                />
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-600 outline-none text-sm"
                            placeholder="visitor@travelmap.lk"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Password</label>
                        <input
                            type="password"
                            required
                            minLength={mode === 'register' ? 6 : undefined}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-blue-600 outline-none text-sm"
                            placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter your password'}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                        {loading ? <i className="fa-solid fa-spinner fa-spin" /> : <i className="fa-solid fa-right-to-bracket" />}
                        <span>{loading ? 'Please wait...' : (mode === 'register' ? 'Register & Continue' : 'Sign In')}</span>
                    </button>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <Link to="/" className="text-blue-600 hover:underline font-semibold flex items-center gap-1">
                            <i className="fa-solid fa-arrow-left" /> Continue as Guest on Map
                        </Link>
                        <div className="flex gap-2">
                            <Link to="/owner/login" className="hover:underline">Owner</Link>
                            <span>·</span>
                            <Link to="/admin/login" className="hover:underline">Admin</Link>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
