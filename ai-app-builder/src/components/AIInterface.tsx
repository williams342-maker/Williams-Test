"use client";

import Image from 'next/image';
import { useEffect, useState } from 'react';

type SavedApp = {
  id: string;
  title: string;
  prompt: string;
  mode: 'html' | 'image';
  result: string;
  imageSrc: string | null;
  updatedAt: number;
};

type GitHubUser = {
  login: string;
  id?: number;
  name?: string | null;
  avatar_url?: string | null;
  html_url?: string | null;
};

export default function AIInterface() {
  const getInitialSavedApps = (): SavedApp[] => {
    if (typeof window === 'undefined') {
      return [];
    }

    const saved = window.localStorage.getItem('ai-app-builder-saved-apps');
    if (!saved) {
      return [];
    }

    try {
      return JSON.parse(saved) as SavedApp[];
    } catch {
      return [];
    }
  };

  const initialSavedApps = getInitialSavedApps();
  const initialApp = initialSavedApps[0] ?? null;

  const [prompt, setPrompt] = useState(initialApp?.prompt ?? '');
  const [appName, setAppName] = useState(initialApp?.title ?? '');
  const [result, setResult] = useState(initialApp?.result ?? '');
  const [imageSrc, setImageSrc] = useState<string | null>(initialApp?.imageSrc ?? null);
  const [generateImage, setGenerateImage] = useState(initialApp?.mode === 'image');
  const [copyMessage, setCopyMessage] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [savedApps, setSavedApps] = useState<SavedApp[]>(initialSavedApps);
  const [activeAppId, setActiveAppId] = useState<string | null>(initialApp?.id ?? null);

  const hasPreview = Boolean(imageSrc || result);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  useEffect(() => {
    window.localStorage.setItem('ai-app-builder-saved-apps', JSON.stringify(savedApps));
  }, [savedApps]);

  const makeTitle = (promptText: string) => {
    const trimmed = appName.trim() || promptText.trim();
    if (!trimmed) {
      return 'Untitled app';
    }
    return trimmed.split('\n')[0].slice(0, 40);
  };

  const selectSavedApp = (id: string) => {
    const app = savedApps.find((item) => item.id === id);
    if (!app) {
      return;
    }

    setActiveAppId(id);
    setAppName(app.title);
    setPrompt(app.prompt);
    setGenerateImage(app.mode === 'image');
    setResult(app.result);
    setImageSrc(app.imageSrc);
    setCopyMessage('');
  };

  const resetCurrentApp = () => {
    setActiveAppId(null);
    setAppName('');
    setPrompt('');
    setGenerateImage(false);
    setResult('');
    setImageSrc(null);
    setCopyMessage('');
  };

  const saveApp = () => {
    const id = activeAppId || crypto.randomUUID();
    const title = makeTitle(prompt);
    const app: SavedApp = {
      id,
      title,
      prompt,
      mode: generateImage ? 'image' : 'html',
      result,
      imageSrc,
      updatedAt: Date.now(),
    };

    setSavedApps((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing) {
        return current.map((item) => (item.id === id ? app : item));
      }
      return [app, ...current];
    });
    setActiveAppId(id);
    setAppName(title);
    setCopyMessage('App saved!');
    window.setTimeout(() => setCopyMessage(''), 2500);
  };

  const deleteApp = (id: string) => {
    setSavedApps((current) => {
      const nextApps = current.filter((item) => item.id !== id);
      if (activeAppId === id) {
        if (nextApps[0]) {
          const next = nextApps[0];
          setActiveAppId(next.id);
          setAppName(next.title);
          setPrompt(next.prompt);
          setGenerateImage(next.mode === 'image');
          setResult(next.result);
          setImageSrc(next.imageSrc);
          setCopyMessage('');
        } else {
          resetCurrentApp();
        }
      }
      return nextApps;
    });
  };

  const handleRedeploy = () => {
    // For now, "Redeploy" opens the exported HTML in a new tab.
    // (This is a UI placeholder since there is no hosting/deploy integration in this project yet.)
    if (!hasPreview) return;
    if (imageSrc) {
      window.open(imageSrc, '_blank');
      return;
    }

    const blob = new Blob([result], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const w = window.open(url, '_blank');
    // Clean up after a delay (best-effort)
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    if (w) {
      // no-op
    }
  };

  const handleGenerate = async () => {
    if (prompt.trim().length === 0) {
      setResult('Please enter a prompt before generating.');
      setImageSrc(null);
      return;
    }

    setIsGenerating(true);
    setResult('Generating...');
    setImageSrc(null);

    try {
      const response = await fetch(`${location.origin}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode: generateImage ? 'image' : 'html' }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => 'Unable to read error body');
        console.error('API error', response.status, text);
        setResult(`API error: ${response.status} ${response.statusText}`);
        return;
      }

      const data = await response.json();
      if (data.image) {
        setImageSrc(data.image);
        setResult('');
      } else {
        setImageSrc(null);
        setResult(data.generatedCode ?? `No generatedCode in response: ${JSON.stringify(data)}`);
      }
    } catch (err) {
      console.error('Fetch failed', err);
      const message = err instanceof Error ? err.message : String(err);
      setResult(`Error connecting to bridge: ${message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExport = () => {
    if (!hasPreview) {
      return;
    }

    if (imageSrc) {
      const link = document.createElement('a');
      link.href = imageSrc;
      link.download = 'preview.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const blob = new Blob([result], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'preview.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    if (!hasPreview) {
      return;
    }

    const text = imageSrc ?? result;

    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopyMessage('Preview copied!');
    window.setTimeout(() => setCopyMessage(''), 2500);
  };

  // GitHub push state
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [githubOwner, setGithubOwner] = useState('');
  const [githubRepo, setGithubRepo] = useState('');
  const [githubPath, setGithubPath] = useState('preview.html');
  const [githubCreateRepo, setGithubCreateRepo] = useState(false);
  const [githubMessage, setGithubMessage] = useState('Add preview from AI App Builder');
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<GitHubUser | null>(null);
  const [githubBranch, setGithubBranch] = useState<string | null>(null);
  const [githubCreateBranch, setGithubCreateBranch] = useState(false);

  const toBase64 = (str: string) => {
    try {
      return btoa(unescape(encodeURIComponent(str)));
    } catch {
      return btoa(str);
    }
  };

  const pushToGitHub = async () => {
    if (!githubOwner || !githubRepo || !githubPath) {
      setPushStatus('Fill required GitHub fields');
      return;
    }

    setPushStatus('Preparing files...');

    try {
      // Optionally create repo
      // Prepare content
      let contentBase64 = '';
      if (imageSrc && imageSrc.startsWith('data:')) {
        const parts = imageSrc.split(',');
        contentBase64 = parts[1] ?? '';
      } else {
        const html = result || '<!-- empty preview -->';
        contentBase64 = toBase64(html);
      }

      setPushStatus('Uploading file via OAuth...');

      const resp = await fetch('/api/github/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner: githubOwner, repo: githubRepo, path: githubPath, message: githubMessage, content: contentBase64, createRepo: githubCreateRepo, branch: githubBranch, createBranch: githubCreateBranch }),
      });

      if (resp.status === 401) {
        setPushStatus('Not signed in. Please sign in with GitHub first.');
        return;
      }

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error ?? 'Unknown error');
      }

      setPushStatus('Pushed successfully');
      setTimeout(() => setPushModalOpen(false), 800);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setPushStatus(`Error: ${message}`);
    }
  };

  // Auto-detect signed-in user when modal opens or on mount
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const r = await fetch('/api/github/me');
        if (!r.ok) return;
        const j = await r.json();
        if (j?.login) {
          setSignedInUser({ login: j.login, id: j.id, name: j.name, avatar_url: j.avatar_url, html_url: j.html_url });
          // Prefill owner if empty
          setGithubOwner((cur) => cur || j.login);
        }
      } catch {
        // ignore
      }
    };

    fetchUser();
  }, []);

  useEffect(() => {
    if (!pushModalOpen) return;
    (async () => {
      try {
        const r = await fetch('/api/github/me');
        if (!r.ok) return;
        const j = await r.json();
        if (j?.login) {
          setSignedInUser({ login: j.login, id: j.id, name: j.name, avatar_url: j.avatar_url, html_url: j.html_url });
          setGithubOwner((cur) => cur || j.login);
        }
      } catch {
        // ignore
      }
    })();
  }, [pushModalOpen]);

  const signOut = async () => {
    try {
      await fetch('/api/github/signout', { method: 'POST' });
    } catch {
      // ignore
    }
    setSignedInUser(null);
  };

  return (
    <section className="w-full max-w-6xl space-y-8">
      <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-sky-600">AI App Builder</p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Build UIs with AI prompts
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
              Describe the component or section you want, then generate HTML or an image preview instantly.
            </p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Quick tips</p>
            <ul className="mt-3 space-y-2">
              <li>Use natural language prompts.</li>
              <li>Toggle image mode for visual assets.</li>
              <li>Export or copy the preview after generation.</li>
            </ul>
            <div className="mt-4">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${signedInUser ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}
                title={signedInUser ? 'OAuth active' : 'Not signed in'}
              >
                <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${signedInUser ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {signedInUser ? 'OAuth active' : 'Not signed in'}
              </span>
            </div>
            {signedInUser ? (
              <div className="mt-4 flex items-center gap-3">
                {signedInUser.avatar_url ? (
                  <Image
                    src={signedInUser.avatar_url}
                    alt={signedInUser.login}
                    width={32}
                    height={32}
                    className="rounded-full"
                    unoptimized
                  />
                ) : null}
                <div className="text-sm">
                  <div className="font-medium text-slate-900">{signedInUser.login}</div>
                  {signedInUser.html_url ? (
                    <a href={signedInUser.html_url} target="_blank" rel="noreferrer" className="text-xs text-slate-500">
                      View on GitHub
                    </a>
                  ) : null}
                </div>
                <button type="button" onClick={signOut} className="ml-3 rounded-2xl bg-red-100 px-3 py-1 text-sm">
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Saved apps as floating left tabs */}
        <div className="mt-8 grid gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-3 px-1">
              <div>
                <p className="text-sm font-semibold text-slate-900">Saved apps</p>
                <p className="text-xs text-slate-500">Hover for actions</p>
              </div>
              <button
                type="button"
                onClick={resetCurrentApp}
                className="rounded-3xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                New
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {savedApps.length > 0 ? (
                savedApps.map((app) => {
                  const isActive = activeAppId === app.id;
                  const isRenaming = renamingId === app.id;

                  return (
                    <div
                      key={app.id}
                      className={`group relative rounded-2xl border px-2 py-2 transition ${
                        isActive
                          ? 'border-sky-600 bg-sky-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isRenaming) return;
                            selectSavedApp(app.id);
                          }}
                          className="flex-1 text-left"
                        >
                          {isRenaming ? (
                            <div className="space-y-2">
                              <input
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const name = renameValue.trim();
                                    if (!name) return;
                                    setSavedApps((current) =>
                                      current.map((it) => (it.id === app.id ? { ...it, title: name, updatedAt: Date.now() } : it))
                                    );
                                    if (activeAppId === app.id) setAppName(name);
                                    setRenamingId(null);
                                    setCopyMessage('Renamed');
                                    window.setTimeout(() => setCopyMessage(''), 2000);
                                  }}
                                  className="rounded-xl bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRenamingId(null)}
                                  className="rounded-xl bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="truncate text-sm font-semibold text-slate-900">{app.title}</div>
                              <div className="truncate text-[11px] text-slate-500">{new Date(app.updatedAt).toLocaleString()}</div>
                            </>
                          )}
                        </button>

                        {/* Hover actions */}
                        {!isRenaming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(app.id);
                                setRenameValue(app.title ?? '');
                              }}
                              className="pointer-events-auto rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 opacity-0 transition group-hover:opacity-100"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteApp(app.id)}
                              className="pointer-events-auto rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 opacity-0 transition group-hover:opacity-100"
                            >
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {isActive ? (
                        <div className="pointer-events-none absolute inset-y-0 left-0 w-1 rounded-l-2xl bg-sky-600" />
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-500">
                  No saved apps yet. Generate an app and save it.
                </div>
              )}
            </div>
          </aside>

          {/* Right side: generator + preview */}
          <div>
            {/* The original right-side UI begins here (left generator etc.) */}
          </div>
        </div>


        <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">App name</label>
            <input
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="Title for this app"
              className="w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-sm focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
            />
            <label className="block text-sm font-medium text-slate-700">Prompt</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="A modern hero section with a call-to-action button"
              className="min-h-[180px] w-full rounded-3xl border border-slate-200 bg-slate-50 px-5 py-4 text-slate-900 shadow-sm focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-4">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={generateImage}
                    onChange={(e) => setGenerateImage(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  Generate image preview
                </label>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className={`w-full rounded-3xl px-6 py-3 text-sm font-semibold text-white shadow-sm transition focus:outline-none focus:ring-2 focus:ring-sky-500 sm:w-auto ${isGenerating ? 'cursor-not-allowed bg-slate-400' : 'bg-sky-600 hover:bg-sky-700'}`}
              >
                {isGenerating ? 'Generating…' : 'Generate'}
              </button>
              <button
                type="button"
                onClick={saveApp}
                disabled={!hasPreview}
                className={`w-full rounded-3xl px-6 py-3 text-sm font-semibold text-white shadow-sm transition focus:outline-none focus:ring-2 focus:ring-sky-500 sm:w-auto ${hasPreview ? 'bg-emerald-600 hover:bg-emerald-700' : 'cursor-not-allowed bg-slate-300 text-slate-500'}`}
              >
                {activeAppId ? 'Update app' : 'Save app'}
              </button>
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200 bg-slate-50 p-6">
            <p className="text-sm font-semibold text-slate-900">Preview actions</p>
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!hasPreview}
                className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-slate-800 text-white hover:bg-slate-900' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
              >
                Copy Preview
              </button>
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Export Preview
                </button>

                <button
                  type="button"
                  onClick={handleRedeploy}
                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-purple-700 text-white hover:bg-purple-800' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Redeploy
                </button>

                <button
                  type="button"
                  onClick={() => setPushModalOpen(true)}
                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Push to GitHub
                </button>

            </div>
            <div className="rounded-3xl bg-white p-4 text-sm text-slate-700 shadow-sm">
              <p className="font-medium text-slate-900">Preview status</p>
              <p className="mt-2 text-slate-600">{hasPreview ? 'Ready to copy or export.' : 'Generate a preview first.'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Preview</h2>
            <p className="mt-1 text-sm text-slate-600">Preview the AI-generated HTML or image.</p>
          </div>
          {copyMessage ? (
            <div className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm">{copyMessage}</div>
          ) : null}
        </div>

        {/* Split screen */}
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
          <div className="space-y-4">
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-900">Preview actions</p>

                <button
                  type="button"
                  onClick={() => {
                    if (!result) return;
                    navigator.clipboard?.writeText?.(result).catch(() => {});
                    setResult(result);
                    window.open('about:blank', '_blank');
                  }}
                  disabled={!result || imageSrc !== null}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${!result || imageSrc !== null ? 'bg-gray-200 text-gray-500 cursor-not-allowed' : 'bg-sky-700 text-white hover:bg-sky-800'}`}
                >
                  Check Code
                </button>

                <button
                  type="button"
                  onClick={handleCopy}

                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-slate-800 text-white hover:bg-slate-900' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Copy Preview
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Export Preview
                </button>
                <button
                  type="button"
                  onClick={() => setPushModalOpen(true)}
                  disabled={!hasPreview}
                  className={`w-full rounded-3xl px-4 py-3 text-sm font-semibold transition ${hasPreview ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-gray-200 text-gray-500 cursor-not-allowed'}`}
                >
                  Push to GitHub
                </button>
              </div>

              <div className="mt-4 rounded-3xl bg-white p-4 text-sm text-slate-700 shadow-sm">
                <p className="font-medium text-slate-900">Preview status</p>
                <p className="mt-2 text-slate-600">{hasPreview ? 'Ready to copy or export.' : 'Generate a preview first.'}</p>
              </div>
            </div>
          </div>

          <div className="min-h-[360px] rounded-3xl border border-slate-200 bg-slate-50 p-6">
            {imageSrc ? (
              <div className="relative mx-auto aspect-[16/9] w-full overflow-hidden rounded-3xl border border-slate-200 bg-black/5">
                <Image
                  src={imageSrc}
                  alt="Generated preview"
                  fill
                  className="object-contain"
                  unoptimized
                  sizes="(max-width: 1024px) 100vw, 1024px"
                />
              </div>
            ) : (
              <div
                className="prose max-w-none whitespace-pre-wrap break-words text-slate-900"
                dangerouslySetInnerHTML={{
                  __html:
                    result ||
                    '<p class="text-slate-500">No preview yet. Generate something to see it here.</p>',
                }}
              />
            )}
          </div>
        </div>

        {pushModalOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <div className="max-w-xl w-full rounded-2xl bg-white p-6 shadow-lg">
              <h3 className="text-lg font-semibold">Push to GitHub</h3>
              <p className="text-sm text-slate-600 mt-1">Provide a personal access token and repo details.</p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => (window.location.href = '/api/github/login')} className="rounded-md bg-black text-white px-3 py-2">Sign in with GitHub</button>
                  <div className="text-sm text-slate-600">Use OAuth to push without sharing a token.</div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${signedInUser ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'}`}
                    title={signedInUser ? 'OAuth active' : 'Not signed in'}
                  >
                    <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${signedInUser ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {signedInUser ? 'OAuth active' : 'Not signed in'}
                  </span>
                  {signedInUser ? (
                    <div className="ml-auto flex items-center gap-3">
                      {signedInUser.avatar_url ? (
                        <Image
                          src={signedInUser.avatar_url}
                          alt={signedInUser.login}
                          width={28}
                          height={28}
                          className="rounded-full"
                          unoptimized
                        />
                      ) : null}
                      <div className="text-sm text-slate-700">
                        <div>Signed in as <span className="font-medium">{signedInUser.login}</span></div>
                        {signedInUser.html_url ? (
                          <a href={signedInUser.html_url} target="_blank" rel="noreferrer" className="text-xs text-slate-500">View profile</a>
                        ) : null}
                      </div>
                      <button type="button" onClick={signOut} className="rounded-md bg-red-100 px-2 py-1 text-sm">Sign out</button>
                    </div>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={githubOwner} onChange={(e) => setGithubOwner(e.target.value)} placeholder="Owner (username/org)" className="rounded-md border px-3 py-2" />
                  <input value={githubRepo} onChange={(e) => setGithubRepo(e.target.value)} placeholder="Repository name" className="rounded-md border px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={githubPath} onChange={(e) => setGithubPath(e.target.value)} placeholder="File path (e.g. preview.html)" className="rounded-md border px-3 py-2" />
                  <input value={githubMessage} onChange={(e) => setGithubMessage(e.target.value)} placeholder="Commit message" className="rounded-md border px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={githubBranch ?? ''} onChange={(e) => setGithubBranch(e.target.value || null)} placeholder="Branch (optional)" className="rounded-md border px-3 py-2" />
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={githubCreateBranch} onChange={(e) => setGithubCreateBranch(e.target.checked)} />
                    <span className="text-sm">Create branch if missing</span>
                  </label>
                </div>
                <label className="inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={githubCreateRepo} onChange={(e) => setGithubCreateRepo(e.target.checked)} />
                  <span>Create repository if it doesn&apos;t exist</span>
                </label>
                {pushStatus ? <div className="text-sm text-slate-700">{pushStatus}</div> : null}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setPushModalOpen(false)} className="rounded-md px-4 py-2 bg-slate-100">Cancel</button>
                <button type="button" onClick={pushToGitHub} className="rounded-md px-4 py-2 bg-indigo-600 text-white">Push</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

    </section>
  );
}
