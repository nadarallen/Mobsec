import { useState, useRef } from 'react';
import api from '../api';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileType2, X, AlertOctagon } from 'lucide-react';

export default function Upload() {
    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);

    const fileInputRef = useRef(null);
    const navigate = useNavigate();

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!uploading) {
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

        // 1. Extension Validation
        if (!selectedFile.name.toLowerCase().endsWith('.apk')) {
            setError("Choose an .apk file.");
            return false;
        }

        // 2. Size Validation (Max 500MB)
        if (selectedFile.size > 500 * 1024 * 1024) {
            setError("File size exceeds the 500MB threshold.");
            return false;
        }

        return true;
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        if (uploading) return;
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
        if (!file) return;

        setUploading(true);
        setError(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            await api.post('/api/scans/upload', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                },
                onUploadProgress: (progressEvent) => {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    setProgress(percentCompleted);
                }
            });

            // Transition to dashboard after successful queueing
            setTimeout(() => {
                navigate('/dashboard');
            }, 1000);

        } catch (err) {
            setError(err.response?.data?.error || "Error uploading file to the pipeline.");
            setUploading(false);
            setProgress(0);
        }
    };

    return (
        <div className="max-w-3xl mx-auto py-8 sm:py-12">
            <div className="text-center mb-10">
                <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">New scan</h1>
                <p className="text-gray-400 text-sm sm:text-base">Upload an Android APK. MobSF scans it in the background and the result appears on the dashboard.</p>
            </div>

            <div
                className="glass-card relative overflow-hidden"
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

                {/* Upload Area */}
                <button
                    type="button"
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    disabled={uploading}
                    className={`w-full border-2 border-dashed rounded-xl p-8 sm:p-12 text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${dragging
                        ? 'border-brand-500 bg-brand-500/10'
                        : 'border-gray-700 bg-gray-800/20 hover:border-gray-500 hover:bg-gray-800/40'
                        } ${uploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <UploadCloud className={`mx-auto h-16 w-16 mb-4 ${dragging ? 'text-brand-400 animate-bounce' : 'text-gray-500'}`} />
                    <span className="block text-xl font-medium text-white mb-2">Drag & Drop your APK here</span>
                    <span className="block text-sm text-gray-500">or click to browse local files (Max 500MB)</span>
                </button>

                {/* Error Handling (always visible even when no file is selected) */}
                {error && (
                    <div className="mt-4 p-3 bg-danger-500/10 border border-danger-500/50 rounded-lg flex items-start gap-3" role="alert">
                        <AlertOctagon className="h-5 w-5 text-danger-500 shrink-0 mt-0.5" />
                        <p className="text-sm text-danger-200">{error}</p>
                    </div>
                )}

                {/* File Preview & Actions */}
                {file && (
                    <div className="mt-6">
                        <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                            <div className="flex items-center gap-4 min-w-0">
                                <div className="p-2 bg-brand-500/20 rounded-lg shrink-0">
                                    <FileType2 className="h-8 w-8 text-brand-400" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-white truncate max-w-[160px] sm:max-w-xs">
                                        {file.name}
                                    </p>
                                    <p className="text-xs text-gray-400">
                                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                                    </p>
                                </div>
                            </div>

                            {!uploading ? (
                                <button
                                    type="button"
                                    aria-label="Remove selected file"
                                    onClick={(e) => { e.stopPropagation(); setFile(null); setError(null); }}
                                    className="p-2 text-gray-400 hover:text-danger-500 transition-colors shrink-0"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            ) : (
                                <span className="text-brand-400 font-medium text-sm shrink-0">{progress}%</span>
                            )}
                        </div>

                        {/* Progress Bar */}
                        {uploading && (
                            <div
                                className="mt-4 h-2 w-full bg-gray-800 rounded-full overflow-hidden"
                                role="progressbar"
                                aria-valuenow={progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-label="Upload progress"
                            >
                                <div
                                    className="h-full bg-brand-500 rounded-full transition-all duration-300 relative"
                                    style={{ width: `${progress}%` }}
                                >
                                    <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                                </div>
                            </div>
                        )}

                        {/* Upload Button */}
                        <div className="mt-6 flex justify-end">
                            <button
                                type="button"
                                onClick={handleUpload}
                                disabled={uploading}
                                className="flex items-center gap-2 px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 text-white rounded-lg font-medium transition-all shadow-lg shadow-brand-500/20"
                            >
                                {uploading ? 'Uploading...' : 'Start scan'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
