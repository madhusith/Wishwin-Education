import React, { useState, useEffect } from 'react';
import DashboardLayout from '../../layouts/DashboardLayout';
import PageHeader from '../../components/PageHeader';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import EmptyState from '../../components/EmptyState';
import {
  Video,
  Calendar,
  Clock,
  Radio,
  ExternalLink,
  GraduationCap,
  Play,
  CheckCircle,
  AlertCircle,
  X,
  Volume2,
  Mic,
  Tv,
  CreditCard,
} from 'lucide-react';
import api from '../../services/api';
import EmbeddedLiveKitRoom from '../../components/EmbeddedLiveKitRoom';
import { useAuth } from '../../hooks/useAuth';
import { useLanguage } from '../../context/LanguageContext';
import { formatValidDate } from '../../utils/dateUtils';

export default function StudentLiveClassesPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Payment Status
  const [paymentStatus, setPaymentStatus] = useState(null);

  // Active Live Classroom Modal
  const [activeSession, setActiveSession] = useState(null);
  const [sessionTokenData, setSessionTokenData] = useState(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);

  const fetchLiveClasses = async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, payRes] = await Promise.allSettled([
        api.get('/live-classes'),
        user?.id ? api.get(`/payments/status/${user.id}`) : Promise.resolve(null),
      ]);
      if (res.status === 'fulfilled' && res.value?.data?.data) {
        setSessions(res.value.data.data);
      }
      if (payRes.status === 'fulfilled' && payRes.value?.data?.data) {
        setPaymentStatus(payRes.value.data.data);
      }
    } catch (err) {
      console.error('Failed to load student live classes:', err);
      setError(err.response?.data?.message || 'Failed to load your live classes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveClasses();
  }, [user?.id]);

  const handleJoinClass = async (session, preferredProvider) => {
    try {
      setJoining(true);
      setJoinError(null);
      setActiveSession(session);

      const res = await api.post('/live/token', {
        liveClassId: session.id,
        preferredProvider,
      });
      const data = res.data;
      setSessionTokenData(data);

      if (data.provider === 'ZOOM' && data.meetingUrl) {
        window.open(data.meetingUrl, '_blank', 'noopener,noreferrer');
        setActiveSession(null);
      }
      // For LIVEKIT, activeSession and sessionTokenData remain set to render EmbeddedLiveKitRoom
    } catch (err) {
      console.error('Failed to join live session:', err);
      setJoinError(err.response?.data?.message || 'Could not join session. Please check your enrollment.');
    } finally {
      setJoining(false);
    }
  };

  const closeLiveRoom = () => {
    setActiveSession(null);
    setSessionTokenData(null);
    setJoinError(null);
  };

  const liveNow = sessions.filter((s) => s.status === 'LIVE');
  const upcoming = sessions.filter((s) => s.status === 'SCHEDULED');
  const past = sessions.filter((s) => ['COMPLETED', 'CANCELLED'].includes(s.status));

  return (
    <DashboardLayout>
      <PageHeader
        title={t('navLiveClasses')}
        subtitle={t('cardLiveDesc')}
        breadcrumbs={[
          { label: t('roleStudent'), href: '/student/dashboard' },
          { label: t('navLiveClasses') },
        ]}
      />

      {error && <ErrorMessage message={error} onRetry={fetchLiveClasses} className="mb-4" />}

      {/* Monthly Class Access & Status Banner (No Renew Button for Students) */}
      {(() => {
        const currentStatus = paymentStatus?.status || (paymentStatus?.isPaid ? 'ACTIVE' : 'PAYMENT_NEEDED');
        const validDateFormatted = formatValidDate(paymentStatus?.validUntil);

        return (
          <div className="mb-6 p-3.5 sm:p-4 rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 text-xs">
            <div className="flex items-start sm:items-center gap-3 sm:gap-3.5 min-w-0">
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  currentStatus === 'ACTIVE'
                    ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
                    : currentStatus === 'PAYMENT_NEEDED'
                    ? 'bg-amber-50 text-amber-600 border-amber-200'
                    : 'bg-rose-50 text-rose-600 border-rose-200'
                }`}
              >
                <CreditCard className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 text-xs sm:text-sm">Monthly Class Pass:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                      currentStatus === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : currentStatus === 'PAYMENT_NEEDED'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-rose-100 text-rose-800 border-rose-200'
                    }`}
                  >
                    {currentStatus === 'ACTIVE' && t('statusActive', 'Active')}
                    {currentStatus === 'PAYMENT_NEEDED' && t('statusPaymentNeeded', 'Payment Needed')}
                    {currentStatus === 'PAYMENT_OVERDUE' && t('statusPaymentOverdue', 'Payment Overdue')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  {paymentStatus?.validUntil ? (
                    <>
                      Valid Date: <strong className="text-slate-800 font-semibold">{validDateFormatted}</strong>{' '}
                      <span className="text-slate-400 mx-1">&bull;</span>
                      <span className="text-slate-500">Class fees and renewals are managed by your parent.</span>
                    </>
                  ) : (
                    <span className="text-slate-500">Class fees and renewals are managed by your parent.</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {joinError && (
        <ErrorMessage message={joinError} onRetry={() => setJoinError(null)} className="mb-4" />
      )}

      {/* LIVE NOW SPOTLIGHT (if active) */}
      {liveNow.length > 0 && (
        <div className="mb-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-red-600 uppercase tracking-wider">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
            </span>
            Live Right Now
          </div>

          <div className="grid grid-cols-1 gap-4">
            {liveNow.map((item) => (
              <div
                key={item.id}
                className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white rounded-2xl p-4 sm:p-6 shadow-lg shadow-red-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-white text-red-700 tracking-wider">
                      🔴 LIVE STREAMING
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white">
                      {item.gradeName} &bull; {item.className}
                    </span>
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-white leading-tight break-words">
                    {item.title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-white/90">
                    <span className="flex items-center gap-1.5 font-medium">
                      <GraduationCap className="w-4 h-4 text-white/80 shrink-0" />
                      Teacher: {item.teacherName}
                    </span>
                    <span className="flex items-center gap-1.5 font-medium">
                      <Clock className="w-4 h-4 text-white/80 shrink-0" />
                      {item.startTime.slice(0, 5)} - {item.endTime.slice(0, 5)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
                  {item.provider === 'BOTH' ? (
                    <>
                      <button
                        onClick={() => handleJoinClass(item, 'LIVEKIT')}
                        disabled={joining}
                        className="w-full sm:w-auto px-5 py-3 rounded-xl bg-white text-red-600 hover:bg-red-50 font-extrabold text-sm shadow-md sm:hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        <span>{joining && activeSession?.id === item.id ? 'Joining...' : 'Join LiveKit (In-App)'}</span>
                      </button>
                      {item.meetingUrl && (
                        <button
                          onClick={() => handleJoinClass(item, 'ZOOM')}
                          disabled={joining}
                          className="w-full sm:w-auto px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-bold text-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <ExternalLink className="w-4 h-4 shrink-0" />
                          <span>Join via Zoom</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      onClick={() => handleJoinClass(item)}
                      disabled={joining}
                      className="w-full sm:w-auto px-6 py-3 rounded-xl bg-white text-red-600 hover:bg-red-50 font-extrabold text-sm shadow-md sm:hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {item.provider === 'ZOOM' || item.provider === 'OTHER' ? (
                        <ExternalLink className="w-4 h-4 shrink-0" />
                      ) : (
                        <Play className="w-4 h-4 fill-current shrink-0" />
                      )}
                      <span>
                        {joining && activeSession?.id === item.id
                          ? 'Joining...'
                          : item.provider === 'ZOOM'
                          ? 'Join Zoom Class'
                          : 'Join Class Now'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scheduled Classes */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
          Upcoming Scheduled Classes
        </h3>

        {loading ? (
          <div className="py-16 bg-white rounded-2xl border border-slate-200/80">
            <LoadingSpinner message="Loading live classes..." />
          </div>
        ) : upcoming.length === 0 && liveNow.length === 0 ? (
          <EmptyState
            icon={Video}
            title="No upcoming live classes"
            description="You don't have any scheduled live sessions today. Check your announcements for weekly updates."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {upcoming.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {item.gradeName} &bull; {item.className}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                      ⏰ SCHEDULED
                    </span>
                  </div>

                  <h4 className="font-bold text-slate-900 text-base leading-snug">
                    {item.title}
                  </h4>

                  {item.description && (
                    <p className="mt-1.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                      <span>{item.teacherName}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {new Date(item.scheduledDate).toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {item.startTime.slice(0, 5)} - {item.endTime.slice(0, 5)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 space-y-2">
                  {item.provider === 'BOTH' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        onClick={() => handleJoinClass(item, 'LIVEKIT')}
                        className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs hover:shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>LiveKit (In-App)</span>
                      </button>
                      {item.meetingUrl && (
                        <button
                          onClick={() => handleJoinClass(item, 'ZOOM')}
                          className="w-full py-2.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Zoom</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => handleJoinClass(item)}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs hover:shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {item.provider === 'ZOOM' || item.provider === 'OTHER' ? (
                        <ExternalLink className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>{item.provider === 'ZOOM' ? 'Join via Zoom' : 'Join Class'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active In-LMS Live Classroom Session */}
      {activeSession && sessionTokenData?.token && sessionTokenData?.serverUrl && (
        <EmbeddedLiveKitRoom
          serverUrl={sessionTokenData.serverUrl}
          token={sessionTokenData.token}
          title={activeSession.title}
          className={`${activeSession.gradeName || ''} - ${activeSession.className || ''}`}
          onLeave={closeLiveRoom}
        />
      )}
    </DashboardLayout>
  );
}
