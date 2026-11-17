import React, { useState, useEffect, useCallback, useRef } from "react";
import { useMsal, useIsAuthenticated } from "@azure/msal-react";
import {
  Mountain,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { loginRequest } from "./authConfig";
import {
  fetchClimbs,
  createClimb,
  requestUploadUrl,
  uploadFileToGcs,
} from "./api";
import { trackBoulderSend } from "./analytics";

const GRADES = [
  "V0",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
  "V7",
  "V8+",
  "6A",
  "6B+",
  "6C+",
  "7A",
  "7B",
];

const HOLD_COLORS = [
  "Purple",
  "Emerald",
  "Crimson",
  "Yellow",
  "Cobalt",
  "Black",
  "Pink",
  "Orange",
];

const SECTORS = ["Cave", "Slab", "Overhang", "Prow", "Barrel", "Comp Wall"];
const STYLES = ["Flash", "Redpoint", "Attempt"];

export default function App() {
  const { instance, accounts } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const activeAccount = accounts[0] || null;

  const [climbs, setClimbs] = useState([]);
  const [loadingClimbs, setLoadingClimbs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null);

  const [grade, setGrade] = useState("V4");
  const [holdColor, setHoldColor] = useState("Purple");
  const [sector, setSector] = useState("Overhang");
  const [style, setStyle] = useState("Flash");
  const [notes, setNotes] = useState("");
  const [photoFile, setPhotoFile] = useState(null);
  const fileInputRef = useRef(null);

  const getIdToken = useCallback(async () => {
    if (!activeAccount) {
      throw new Error("No active Microsoft Entra ID account.");
    }
    const tokenResponse = await instance.acquireTokenSilent({
      ...loginRequest,
      account: activeAccount,
    });
    return tokenResponse.idToken || tokenResponse.accessToken;
  }, [instance, activeAccount]);

  const loadClimbs = useCallback(async () => {
    if (!isAuthenticated || !activeAccount) return;
    setLoadingClimbs(true);
    try {
      const token = await getIdToken();
      const data = await fetchClimbs(token);
      setClimbs(data.climbs || []);
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err.message || "Could not load climbs from Cloud Run.",
      });
    } finally {
      setLoadingClimbs(false);
    }
  }, [isAuthenticated, activeAccount, getIdToken]);

  useEffect(() => {
    if (isAuthenticated) {
      loadClimbs();
    } else {
      setClimbs([]);
    }
  }, [isAuthenticated, loadClimbs]);

  const handleLogin = async () => {
    try {
      await instance.loginPopup(loginRequest);
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: `Entra ID Login error: ${err.message}`,
      });
    }
  };

  const handleLogout = async () => {
    try {
      await instance.logoutPopup({
        mainWindowRedirectUri: window.location.origin,
      });
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: `Logout error: ${err.message}`,
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusBanner(null);

    try {
      const token = await getIdToken();

      // Step 1: Create the climb document in Firestore via Cloud Run
      const createdClimb = await createClimb(token, {
        grade,
        hold_color: holdColor,
        sector,
        style,
        notes,
      });

      // Step 2: If a photo is selected, request a GCS V4 Signed PUT URL and upload directly to GCS
      if (photoFile) {
        const uploadData = await requestUploadUrl(
          token,
          createdClimb.id,
          photoFile
        );
        await uploadFileToGcs(uploadData.upload_url, photoFile);
      }

      // Step 3: Trigger Google Analytics 4 custom event
      trackBoulderSend({
        grade,
        style,
        has_photo: Boolean(photoFile),
      });

      setStatusBanner({
        type: "success",
        message: photoFile
          ? `Logged ${grade} (${style}) & uploaded route photo to GCS! Cloud Function is now generating thumbnail...`
          : `Logged ${grade} (${style}) to Firestore!`,
      });

      setNotes("");
      setPhotoFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await loadClimbs();
    } catch (err) {
      setStatusBanner({
        type: "error",
        message: err.message || "Failed to log climb.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Mountain className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                Boulder Trainer
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-800 text-emerald-400 border border-slate-700">
                  Azure + GCP
                </span>
              </h1>
              <p className="text-xs text-slate-400">
                Multi-Cloud Bouldering Send &amp; Route Tracker
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isAuthenticated && activeAccount ? (
              <>
                <div className="hidden sm:flex flex-col items-end text-right">
                  <span className="text-xs font-medium text-slate-200 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    {activeAccount.name || activeAccount.username}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Microsoft Entra ID
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <button
                onClick={handleLogin}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition"
              >
                <LogIn className="w-4 h-4" />
                Sign In with Entra ID
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {statusBanner && (
          <div
            className={`mb-6 p-4 rounded-xl border text-sm flex items-center justify-between ${
              statusBanner.type === "error"
                ? "bg-rose-950/50 border-rose-800 text-rose-200"
                : "bg-emerald-950/50 border-emerald-800 text-emerald-200"
            }`}
          >
            <span>{statusBanner.message}</span>
            <button
              onClick={() => setStatusBanner(null)}
              className="text-xs underline ml-4 opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center max-w-xl mx-auto my-12">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto mb-4">
              <Mountain className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">
              Track Every Send Across Clouds
            </h2>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">
              Authenticate via <strong>Microsoft Entra ID</strong> on Azure
              Static Web Apps to log your boulder problems to{" "}
              <strong>Google Cloud Run &amp; Firestore</strong>, upload beta
              photos directly to <strong>Google Cloud Storage</strong> via V4
              Signed URLs, and inspect asynchronous thumbnail metadata generated
              by <strong>Cloud Run Functions</strong>.
            </p>
            <button
              onClick={handleLogin}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition"
            >
              <LogIn className="w-4 h-4" />
              Sign In with Microsoft Entra ID
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Log Climb Form */}
            <section className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  Log a Boulder Climb
                </h2>
                <p className="text-xs text-slate-400 mb-5">
                  Submits JWT to Cloud Run, uploads photo via V4 Signed URL, and
                  fires GA4 <code className="text-emerald-400">log_boulder_send</code>.
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Grade
                      </label>
                      <select
                        value={grade}
                        onChange={(e) => setGrade(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Hold Color
                      </label>
                      <select
                        value={holdColor}
                        onChange={(e) => setHoldColor(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {HOLD_COLORS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Wall Sector
                      </label>
                      <select
                        value={sector}
                        onChange={(e) => setSector(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {SECTORS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Send Style
                      </label>
                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value)}
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {STYLES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Beta / Notes
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Crux heel hook on the third volume..."
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Route Photo (Optional — Triggers Serverless Thumbnailer)
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) =>
                        setPhotoFile(e.target.files?.[0] || null)
                      }
                      className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-emerald-400 hover:file:bg-slate-700 cursor-pointer"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 shadow-lg shadow-emerald-500/20 transition"
                  >
                    <Upload className="w-4 h-4" />
                    {submitting ? "Logging Climb..." : "Log Boulder Send"}
                  </button>
                </form>
              </div>
            </section>

            {/* Right Column: Logged Climbs List */}
            <section className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Your Logged Sends ({climbs.length})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Click Refresh after uploading a photo to view the async
                      Cloud Function thumbnail update.
                    </p>
                  </div>
                  <button
                    onClick={loadClimbs}
                    disabled={loadingClimbs}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        loadingClimbs ? "animate-spin text-emerald-400" : ""
                      }`}
                    />
                    Refresh
                  </button>
                </div>

                {climbs.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl">
                    <ImageIcon className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <p className="text-sm text-slate-400">
                      No boulder sends logged yet. Log your first climb on the
                      left!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {climbs.map((climb) => {
                      const isProcessed = climb.image_status === "processed";
                      const isPending =
                        climb.image_status === "pending" ||
                        climb.image_status === "uploading";
                      const meta = climb.image_metadata;

                      return (
                        <div
                          key={climb.id}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-col sm:flex-row gap-4 justify-between"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {climb.grade}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-slate-800 text-slate-200">
                                {climb.style}
                              </span>
                              <span className="text-xs text-slate-400">
                                {climb.hold_color} Holds &bull; {climb.sector}
                              </span>
                            </div>

                            {climb.notes && (
                              <p className="text-xs text-slate-300 leading-relaxed">
                                {climb.notes}
                              </p>
                            )}

                            {/* Serverless Photo Status Badge */}
                            <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              {isProcessed ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" />
                                  processed
                                  {meta &&
                                    ` (${meta.width}x${meta.height} ${meta.format} → thumb ${meta.thumbnail_width}x${meta.thumbnail_height})`}
                                </span>
                              ) : isPending ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800">
                                  <Clock className="w-3 h-3 animate-pulse" />
                                  pending ({climb.image_status} — awaiting Cloud
                                  Function)
                                </span>
                              ) : (
                                <span className="text-slate-500">
                                  No route photo attached
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Thumbnail preview via V4 Signed GET URL */}
                          {(climb.thumbnail_url || climb.image_url) && (
                            <a
                              href={climb.image_url || climb.thumbnail_url}
                              target="_blank"
                              rel="noreferrer"
                              className="w-24 h-24 rounded-lg overflow-hidden border border-slate-800 bg-slate-900 shrink-0 block"
                            >
                              <img
                                src={climb.thumbnail_url || climb.image_url}
                                alt={`${climb.grade} route`}
                                className="w-full h-full object-cover hover:scale-105 transition"
                              />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

