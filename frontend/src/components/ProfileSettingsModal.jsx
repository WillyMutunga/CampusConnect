import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api';
import { User, KeyRound, X, CheckCircle2, AlertCircle, Camera } from 'lucide-react';

export default function ProfileSettingsModal({ isOpen, onClose }) {
  const { staff, setStaff } = useAuth();
  const [tab, setTab] = useState('profile'); // 'profile' | 'password'

  // Profile fields
  const [phone, setPhone] = useState('');
  const [officeRoom, setOfficeRoom] = useState('');
  const [consultationHours, setConsultationHours] = useState('');
  const [teachingUnits, setTeachingUnits] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const photoInputRef = useRef(null);

  useEffect(() => {
    if (isOpen && staff) {
      setPhone(staff.phone || '');
      setOfficeRoom(staff.office_room || '');
      setConsultationHours(staff.consultation_hours || '');
      setTeachingUnits(staff.teaching_units || '');
      setAvatarUrl(staff.avatar_url || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setSuccessMsg('');
    }
  }, [isOpen, staff]);

  if (!isOpen) return null;

  const compressImageToBase64 = (file, maxDim = 512, quality = 0.85) =>
    new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          URL.revokeObjectURL(objectUrl);
          resolve({
            base64Data: dataUrl.split(',')[1],
            mimeType: 'image/jpeg',
            fileName: 'avatar.jpg'
          });
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read the selected image file.'));
      };
      img.src = objectUrl;
    });

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('Selected image is too large (max 15 MB).');
      return;
    }
    setError('');
    setSuccessMsg('');
    setUploadingPhoto(true);
    try {
      let payload;
      try {
        payload = await compressImageToBase64(file, 512, 0.85);
      } catch {
        // Fallback to raw base64 if canvas decode fails
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Profile photo must be 5 MB or smaller.');
        }
        const rawDataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Could not read image file.'));
          reader.readAsDataURL(file);
        });
        payload = {
          base64Data: rawDataUrl.split(',')[1] || '',
          mimeType: file.type || 'image/jpeg',
          fileName: file.name || 'avatar.jpg'
        };
      }

      const res = await apiClient.post('/staff/me/avatar', {
        file_name: payload.fileName,
        mime_type: payload.mimeType,
        base64_data: payload.base64Data
      });
      if (res.data?.success && res.data.avatar_url) {
        setAvatarUrl(res.data.avatar_url);
        const merged = { ...staff, avatar_url: res.data.avatar_url };
        setStaff(merged);
        localStorage.setItem('campus_staff', JSON.stringify(merged));
        setSuccessMsg('Profile photo uploaded successfully!');
      } else {
        setError(res.data?.error || 'Failed to upload profile photo.');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');

    try {
      const res = await apiClient.put('/staff/me', {
        phone: phone.trim(),
        office_room: officeRoom.trim(),
        consultation_hours: consultationHours.trim(),
        teaching_units: teachingUnits.trim(),
        avatar_url: avatarUrl.trim()
      });

      if (res.data?.success && res.data.staff) {
        const merged = { ...staff, ...res.data.staff };
        setStaff(merged);
        localStorage.setItem('campus_staff', JSON.stringify(merged));
        setSuccessMsg('Your profile has been updated.');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiClient.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword
      });
      if (res.data?.success) {
        setSuccessMsg('Password changed successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* Header */}
        <div className="p-4 bg-zinc-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <img
              src={avatarUrl || staff?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
              alt=""
              className="w-8 h-8 rounded-full object-cover ring-2 ring-indigo-200 dark:ring-slate-700"
            />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Account &amp; Profile Settings</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {staff?.first_name} {staff?.last_name} • {staff?.payroll_number}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-4 pt-2 gap-4 text-xs">
          <button
            type="button"
            onClick={() => { setTab('profile'); setError(''); setSuccessMsg(''); }}
            className={`pb-2 font-semibold border-b-2 flex items-center space-x-1.5 transition-colors ${
              tab === 'profile'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>My Profile</span>
          </button>
          <button
            type="button"
            onClick={() => { setTab('password'); setError(''); setSuccessMsg(''); }}
            className={`pb-2 font-semibold border-b-2 flex items-center space-x-1.5 transition-colors ${
              tab === 'password'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Change Password</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-4 text-xs overflow-y-auto">
          {error && (
            <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="mb-3 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              {/* Profile Photo Upload */}
              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-zinc-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <img
                  src={avatarUrl || staff?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                  alt=""
                  className="w-12 h-12 rounded-full object-cover ring-2 ring-indigo-200 dark:ring-slate-700 flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-100">Profile Photo</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">JPG, PNG or WEBP (auto-resized for fast upload)</div>
                </div>
                <input
                  type="file"
                  ref={photoInputRef}
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex-shrink-0 disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload'}</span>
                </button>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Office Room</label>
                <input
                  type="text"
                  value={officeRoom}
                  onChange={(e) => setOfficeRoom(e.target.value)}
                  placeholder="e.g. Tech Complex, Block A, Room 204"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone / Extension</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX / Ext. 301"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Consultation Hours</label>
                <input
                  type="text"
                  value={consultationHours}
                  onChange={(e) => setConsultationHours(e.target.value)}
                  placeholder="e.g. Tuesdays & Thursdays, 14:00 - 16:30"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Teaching Units / Research Focus</label>
                <textarea
                  rows={2}
                  value={teachingUnits}
                  onChange={(e) => setTeachingUnits(e.target.value)}
                  placeholder="e.g. CS 305: Operating Systems, CS 401: Distributed Systems"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 resize-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Profile Photo URL (Optional)</label>
                <input
                  type="text"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://... or uploaded automatically"
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  Close
                </button>
                <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold">
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Current Password *</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">New Password * (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Confirm New Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  Close
                </button>
                <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold">
                  {saving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
