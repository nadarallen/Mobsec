import { useState, useRef, useEffect } from 'react';
import api from '../api';
import { useNavigate } from 'react-router';
import { UploadCloud, FileType2, X, AlertOctagon, Loader2 } from 'lucide-react';

function formatFileSize(bytes) {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Upload() {
    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [queued, setQueued] = useState(false);

    const fileInputRef = useRef(null);
    const redirectTimerRef = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'New scan, Mobsec';
        return () => {
            if (redirectTimerRef.current) {
                clearTimeout(redirectTimerRef.current);
            }
        };
    }, []);

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!uploading && !queued) {
            setDragging(true);
        }
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setDragging(false);
    };

    const validateFile = (selectedFile) => {
        setError(null);
        if (!selectedFile) return false;

        if (!selectedFile.name.toLowerCase().endsWith('.apk')) {
            setError('Choose an .apk file.');
            return false;
        }

        if (selectedFile.size > 150 * 1024 * 1024) {
            setError('File is larger than 150 MB.');
            return false;
        }

        return true;
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        if (uploading || queued) return;
        const droppedFile = e.dataTransfer.files[0];

        if (validateFile(droppedFile)) {
            setFile(droppedFile);
        } else {
            setFile(null);
        }
    };

    const handleFileInput = (e) => {
        const selectedFile = e.target.files[0];
        e.target.value = '';
        if (validateFile(selectedFile)) {
            setFile(selectedFile);
        } else {
            setFile(null);
        }
    };

    const handleUpload = async () => {
        if (!file || uploading || queued) return;

        setUploading(true);
        setError(null);
        setProgress(0);

        const formData = new FormData();
        formData.append('file', file);

        try {
            await api.post('/api/scans/upload', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                },
                onUploadProgress: (progressEvent) => {
                    if (!progressEvent.total) return;
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    setProgress(percentCompleted);
                }
            });

            setUploading(false);
            setQueued(true);

            redirectTimerRef.current = setTimeout(() => {
                navigate('/dashboard');
            }, 1000);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not upload the file. Check your connection and try again.');
            setUploading(false);
            setProgress(0);
        }
    };

    const isBusy = uploading || queued;

    return (
        <div className="max-w-3xl mx-auto py-4 sm:py-8">
            <div className="mb-6 sm:mb-8">
                <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">New scan</h1>
                <p className="text-gray-300 text-sm sm:text-base">
                    Upload an Android APK. MobSF scans it in the background and the result appears on the dashboard.
                </p>
            </div>

            <div
                className="surface-card"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
            >
                <input
                    id="apk-file-input"
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileInput}
                    accept=".apk"
                    className="hidden"
                />

                <button
                    type="button"
                    onClick={() => !isBusy && fileInputRef.current?.click()}
                    disabled={isBusy}
                    className={`w-full min-h-[160px] border-2 border-dashed rounded-xl p-6 sm:p-10 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                        dragging
                            ? 'border-brand-500 bg-brand-950/40'
                            : 'border-gray-600 bg-gray-950/50 hover:border-gray-500 hover:bg-gray-900'
                    } ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <UploadCloud
                        className={`mx-auto h-12 w-12 mb-3 ${dragging ? 'text-brand-400' : 'text-gray-400'}`}
                        aria-hidden="true"
                    />
                    <span className="block text-base sm:text-lg font-medium text-white mb-1">
                        <span className="md:hidden">Choose an APK</span>
                        <span className="hidden md:inline">Drag and drop an APK here, or click to choose</span>
                    </span>
                    <span className="block text-sm text-gray-300">APK, up to 150 MB</span>
                </button>

                {file && (
                    <div className="mt-6 space-y-4">
                        <div className="flex items-center justify-between gap-3 p-4 bg-gray-950 rounded-lg border border-gray-700">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="p-2 bg-brand-950 rounded-lg shrink-0">
                                    <FileType2 className="h-6 w-6 text-brand-400" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-white truncate" title={file.name}>
                                        {file.name}
                                    </p>
                                    <p className="text-xs text-gray-300 tabular-nums">
                                        {formatFileSize(file.size)}
                                    </p>
                                </div>
                            </div>

                            {!isBusy ? (
                                <button
                                    type="button"
                                    aria-label="Remove selected file"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setFile(null);
                                        setError(null);
                                    }}
                                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-gray-300 hover:text-danger-400 hover:bg-gray-800 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                >
                                    <X className="h-5 w-5" aria-hidden="true" />
                                </button>
                            ) : (
                                <span className="text-brand-400 font-medium text-sm tabular-nums shrink-0">
                                    {queued ? '100%' : `${progress}%`}
                                </span>
                            )}
                        </div>

                        {isBusy && (
                            <div
                                className="h-2 w-full bg-gray-800 rounded-full overflow-hidden"
                                role="progressbar"
                                aria-valuenow={queued ? 100 : progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label="Upload progress"
                            >
                                <div
                                    className="h-full bg-brand-500 rounded-full transition-all duration-150"
                                    style={{ width: `${queued ? 100 : progress}%` }}
                                />
                            </div>
                        )}

                        {error && (
                            <div
                                className="p-3 bg-danger-950 border border-danger-500 rounded-lg flex items-start gap-3"
                                role="alert"
                            >
                                <AlertOctagon className="h-5 w-5 text-danger-400 shrink-0 mt-0.5" aria-hidden="true" />
                                <p className="text-sm text-danger-200">{error}</p>
                            </div>
                        )}

                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={handleUpload}
                                disabled={isBusy}
                                className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-2 px-6 py-2.5 bg-brand-700 hover:bg-brand-800 disabled:bg-gray-700 text-white rounded-lg font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            >
                                {queued ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                        <span>Queued, opening the dashboard</span>
                                    </>
                                ) : uploading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                        <span>Uploading, {progress}%</span>
                                    </>
                                ) : error ? (
                                    'Try again'
                                ) : (
                                    'Start scan'
                                )}
                            </button>
                        </div>
                    </div>
                )}

                {!file && error && (
                    <div
                        className="mt-4 p-3 bg-danger-950 border border-danger-500 rounded-lg flex items-start gap-3"
                        role="alert"
                    >
                        <AlertOctagon className="h-5 w-5 text-danger-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="text-sm text-danger-200">{error}</p>
                    </div>
                )}
            </div>
        </div>
    );
}
