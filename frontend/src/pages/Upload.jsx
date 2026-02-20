import { useState, useRef, useContext } from 'react';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileType2, X, AlertOctagon, CheckCircle2 } from 'lucide-react';

export default function Upload() {
    const [file, setFile] = useState(null);
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);

    const fileInputRef = useRef(null);
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleDragOver = (e) => {
        e.preventDefault();
        setDragging(true);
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
            setError("Strict Policy: Only .apk files are permitted.");
            return false;
        }

        // 2. Size Validation (Max 100MB)
        if (selectedFile.size > 100 * 1024 * 1024) {
            setError("File size exceeds the 100MB threshold.");
            return false;
        }

        return true;
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        const droppedFile = e.dataTransfer.files[0];

        if (validateFile(droppedFile)) {
            setFile(droppedFile);
        }
    };

    const handleFileInput = (e) => {
        const selectedFile = e.target.files[0];
        if (validateFile(selectedFile)) {
            setFile(selectedFile);
        }
    };

    const handleUpload = async () => {
        if (!file) return;

        setUploading(true);
        setError(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const token = JSON.parse(localStorage.getItem('mobsf_user'))?.token;

            await axios.post('http://localhost:3000/api/scans/upload', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    'Authorization': `Bearer ${token}`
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
            console.error(err);
            setError(err.response?.data?.error || "Error uploading file to the pipeline.");
            setUploading(false);
            setProgress(0);
        }
    };

    return (
        <div className="max-w-3xl mx-auto py-12">
            <div className="text-center mb-10">
                <h1 className="text-3xl font-bold text-white mb-2">Initialize Security Scan</h1>
                <p className="text-gray-400">Upload your Android APK bundle below. The file will be streamed directly into the MobSF static analysis pipeline.</p>
            </div>

            <div className="glass-card relative overflow-hidden">

                {/* Upload Area */}
                <div
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-xl p-12 text-center transition-all cursor-pointer ${dragging
                            ? 'border-brand-500 bg-brand-500/10'
                            : 'border-gray-700 bg-gray-800/20 hover:border-gray-500 hover:bg-gray-800/40'
                        } ${uploading ? 'pointer-events-none opacity-50' : ''}`}
                >
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileInput}
                        accept=".apk"
                        className="hidden"
                    />

                    <UploadCloud className={`mx-auto h-16 w-16 mb-4 ${dragging ? 'text-brand-400 animate-bounce' : 'text-gray-500'}`} />
                    <h3 className="text-xl font-medium text-white mb-2">Drag & Drop your APK here</h3>
                    <p className="text-sm text-gray-500">or click to browse local files (Max 100MB)</p>
                </div>

                {/* File Preview & Actions */}
                {file && (
                    <div className="mt-6">
                        <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                            <div className="flex items-center gap-4">
                                <div className="p-2 bg-brand-500/20 rounded-lg">
                                    <FileType2 className="h-8 w-8 text-brand-400" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-white truncate max-w-[200px] sm:max-w-xs">
                                        {file.name}
                                    </p>
                                    <p className="text-xs text-gray-400">
                                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                                    </p>
                                </div>
                            </div>

                            {!uploading ? (
                                <button
                                    onClick={(e) => { e.stopPropagation(); setFile(null); }}
                                    className="p-2 text-gray-400 hover:text-danger-500 transition-colors"
                                >
                                    <X className="h-5 w-5" />
                                </button>
                            ) : (
                                <span className="text-brand-400 font-medium text-sm">{progress}%</span>
                            )}
                        </div>

                        {/* Error Handling */}
                        {error && (
                            <div className="mt-4 p-3 bg-danger-500/10 border border-danger-500/50 rounded-lg flex items-start gap-3">
                                <AlertOctagon className="h-5 w-5 text-danger-500 shrink-0 mt-0.5" />
                                <p className="text-sm text-danger-200">{error}</p>
                            </div>
                        )}

                        {/* Progress Bar */}
                        {uploading && (
                            <div className="mt-4 h-2 w-full bg-gray-800 rounded-full overflow-hidden">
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
                                onClick={handleUpload}
                                disabled={uploading}
                                className="flex items-center gap-2 px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 text-white rounded-lg font-medium transition-all shadow-lg shadow-brand-500/20"
                            >
                                {uploading ? (
                                    <>Processing Pipeline <span className="flex h-3 w-3 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span></span></>
                                ) : (
                                    <>Initialize Scan</>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
