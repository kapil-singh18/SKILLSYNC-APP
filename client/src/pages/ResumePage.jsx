import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  Skeleton,
  SkeletonText,
} from '../components/ui';
import { useResumeStore } from '../store/resumeStore';
import { useToastStore } from '../store/toastStore';

const MAX_RESUMES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_EXT_REGEX = /\.(pdf|docx)$/i;

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return '';
  }
}

function getStatusBadge(status) {
  switch (status) {
    case 'analyzed':
      return { variant: 'success', label: 'Analyzed' };
    case 'analyzing':
      return { variant: 'accent', label: 'Analyzing' };
    case 'failed':
      return { variant: 'danger', label: 'Needs attention' };
    default:
      return { variant: 'neutral', label: 'Ready to analyze' };
  }
}

function mapUploadServerError(err) {
  if (!err) return '';
  switch (err.code) {
    case 'INVALID_RESUME_FILE':
      return (
        err.message ||
        'Unsupported or mismatched file type. Upload a valid PDF (.pdf) or Word (.docx) document.'
      );
    case 'FILE_TOO_LARGE':
      return 'This file exceeds the 5 MB upload limit. Please compress it or upload a smaller PDF or DOCX.';
    case 'FILE_TOO_LONG':
      return (
        err.message ||
        'This resume exceeds the 10-page or 30,000-character limit. Please upload a shorter resume.'
      );
    case 'TEXT_TOO_SHORT':
      return (
        err.message ||
        'Could not extract enough readable text. If this is a scanned PDF, OCR is not supported—please upload a text-based PDF or DOCX.'
      );
    case 'DUPLICATE_RESUME':
      return 'You have already uploaded a resume with this exact text content.';
    case 'RESUME_LIMIT_REACHED':
      return `You can keep up to ${MAX_RESUMES} resumes. Delete an existing resume before uploading another.`;
    case 'RATE_LIMIT_EXCEEDED':
      return err.message || 'Upload rate limit reached. Please try again later.';
    case 'SERVICE_NOT_CONFIGURED':
      return (
        err.message ||
        'Resume storage is not configured on this server yet.'
      );
    case 'PARSE_TIMEOUT':
    case 'RESUME_PARSE_FAILED':
      return (
        err.message ||
        'We could not read text from this file. Make sure it is a valid, unencrypted PDF or DOCX.'
      );
    default:
      return err.message || 'Could not upload your resume. Please try again.';
  }
}

function triggerSignedDownload(url) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function ResumePage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const resumes = useResumeStore((s) => s.resumes);
  const listStatus = useResumeStore((s) => s.listStatus);
  const listError = useResumeStore((s) => s.listError);
  const uploading = useResumeStore((s) => s.uploading);
  const uploadProgress = useResumeStore((s) => s.uploadProgress);
  const uploadError = useResumeStore((s) => s.uploadError);
  const analyzingIds = useResumeStore((s) => s.analyzingIds);
  const mutatingId = useResumeStore((s) => s.mutatingId);

  const fetchAll = useResumeStore((s) => s.fetchAll);
  const upload = useResumeStore((s) => s.upload);
  const clearUploadError = useResumeStore((s) => s.clearUploadError);
  const analyze = useResumeStore((s) => s.analyze);
  const setPrimary = useResumeStore((s) => s.setPrimary);
  const rename = useResumeStore((s) => s.rename);
  const remove = useResumeStore((s) => s.remove);
  const getDownloadUrl = useResumeStore((s) => s.getDownloadUrl);

  const addToast = useToastStore((s) => s.addToast);

  const [dragActive, setDragActive] = useState(false);
  const [clientValidationError, setClientValidationError] = useState('');

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    fetchAll().catch(() => {});
  }, [fetchAll]);

  const atResumeCap = resumes.length >= MAX_RESUMES;
  const displayedUploadError =
    clientValidationError || (uploadError ? mapUploadServerError(uploadError) : '');

  const openFilePicker = () => {
    if (uploading || atResumeCap) return;
    fileInputRef.current?.click();
  };

  const handleSelectedFile = async (file) => {
    if (!file) return;
    setClientValidationError('');
    clearUploadError();

    if (atResumeCap) {
      setClientValidationError(
        `You already have ${MAX_RESUMES} resumes. Delete one before uploading a new file.`,
      );
      return;
    }

    const fileName = file.name || '';
    if (/\.doc$/i.test(fileName)) {
      setClientValidationError(
        'Legacy .doc files are not supported. Please save your resume as PDF (.pdf) or DOCX (.docx).',
      );
      return;
    }

    if (!ACCEPTED_EXT_REGEX.test(fileName)) {
      setClientValidationError(
        'Only PDF (.pdf) and Word (.docx) files are accepted.',
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setClientValidationError(
        'File exceeds the 5 MB limit. Please upload a smaller PDF or DOCX file.',
      );
      return;
    }

    if (file.size === 0) {
      setClientValidationError('The selected file is empty.');
      return;
    }

    try {
      const created = await upload(file);
      addToast({
        variant: 'success',
        title: 'Resume uploaded',
        description: `"${created.label}" is ready for AI analysis whenever you want.`,
      });
    } catch {
      // Handled by uploadError in store
    }
  };

  const handleFileInputChange = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer?.files?.[0] || null;
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleAnalyzeClick = (resumeId) => {
    analyze(resumeId).catch(() => {});
    navigate(`/resume/${resumeId}`);
  };

  const handleSetPrimary = async (resume) => {
    try {
      await setPrimary(resume.id);
      addToast({
        variant: 'success',
        title: 'Primary resume updated',
        description: `"${resume.label}" is now your primary resume.`,
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Could not update primary resume',
        description: err.message || 'Please try again.',
      });
    }
  };

  const openRenameModal = (resume) => {
    setRenameTarget(resume);
    setRenameValue(resume.label || '');
    setRenameError('');
  };

  const submitRename = async (event) => {
    event.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameValue.replace(/\s+/g, ' ').trim();
    if (!trimmed) {
      setRenameError('Enter a resume label.');
      return;
    }
    if (trimmed.length > 80) {
      setRenameError('Label cannot exceed 80 characters.');
      return;
    }

    try {
      await rename(renameTarget.id, trimmed);
      setRenameTarget(null);
      addToast({
        variant: 'success',
        title: 'Resume renamed',
      });
    } catch (err) {
      setRenameError(err.message || 'Could not rename resume.');
    }
  };

  const handleDownload = async (resume) => {
    setDownloadingId(resume.id);
    try {
      const { url } = await getDownloadUrl(resume.id);
      if (url) {
        triggerSignedDownload(url);
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Download unavailable',
        description:
          err.message || 'Could not generate a secure download link right now.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await remove(target.id);
      setDeleteTarget(null);
      addToast({
        variant: 'info',
        title: 'Resume deleted',
        description: `"${target.label}" and its analysis were removed.`,
      });
    } catch (err) {
      setDeleteTarget(null);
      addToast({
        variant: 'error',
        title: 'Delete failed',
        description: err.message || 'Could not delete resume.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl flex flex-col gap-6 pb-12">
      <PageHeader
        eyebrow="Career readiness"
        title="Resume"
        description="Upload your PDF or DOCX resume to extract insights, check ATS readiness, and import verified skill candidates."
        action={
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={uploading || atResumeCap}
            onClick={openFilePicker}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload resume</span>
          </Button>
        }
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleFileInputChange}
      />

      <Card>
        <CardContent className="py-5 flex flex-col gap-4">
          <button
            type="button"
            disabled={uploading || atResumeCap}
            aria-label="Upload resume file. Accepts PDF or DOCX up to 5 MB."
            onClick={openFilePicker}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading && !atResumeCap) setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragActive(false);
            }}
            onDrop={handleDrop}
            className={`w-full rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors duration-150 flex flex-col items-center justify-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              atResumeCap
                ? 'border-border bg-surface opacity-60 cursor-not-allowed'
                : dragActive
                  ? 'border-accent bg-accent-subtle cursor-pointer'
                  : 'border-border bg-surface-raised hover:border-accent/60 hover:bg-surface cursor-pointer'
            }`}
          >
            <div className="h-11 w-11 rounded-full bg-accent-subtle text-accent-text flex items-center justify-center">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-foreground">
                {atResumeCap
                  ? `Maximum of ${MAX_RESUMES} resumes reached`
                  : uploading
                    ? 'Uploading and verifying your file...'
                    : 'Drop your resume here, or click to browse'}
              </span>
              <span className="text-xs text-muted">
                PDF or DOCX only · Up to 5 MB · Max 10 PDF pages · Up to {MAX_RESUMES} stored resumes
              </span>
            </div>
          </button>

          {uploading && (
            <ProgressBar
              value={uploadProgress}
              max={100}
              label="Uploading resume"
              showValue
            />
          )}

          {displayedUploadError && (
            <div
              role="alert"
              className="rounded-md bg-danger-subtle border border-danger/30 p-3.5 text-sm text-danger-text flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{displayedUploadError}</span>
            </div>
          )}

          <p className="text-xs text-muted">
            Only you can see your resume. Text is analyzed by AI with contact details removed.
          </p>
        </CardContent>
      </Card>

      {listStatus === 'loading' && resumes.length === 0 ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="py-5 flex flex-col gap-3">
              <Skeleton className="h-5 w-52" />
              <SkeletonText lines={2} />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-5 flex flex-col gap-3">
              <Skeleton className="h-5 w-44" />
              <SkeletonText lines={2} />
            </CardContent>
          </Card>
        </div>
      ) : listStatus === 'error' && resumes.length === 0 ? (
        <ErrorState
          title="Unable to load your resumes"
          description={listError || 'Please try again.'}
          onRetry={() => fetchAll().catch(() => {})}
        />
      ) : resumes.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No resumes uploaded yet"
          description="Only you can see your resume. Text is analyzed by AI with contact details removed."
          action={
            <Button type="button" variant="primary" size="sm" onClick={openFilePicker}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload your first resume</span>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-foreground">
              Your resumes
            </h2>
            <span className="text-xs font-mono tabular-nums text-muted">
              {resumes.length}/{MAX_RESUMES} stored
            </span>
          </div>

          <div className="flex flex-col gap-4">
            {resumes.map((item) => {
              const isAnalyzing =
                Boolean(analyzingIds[item.id]) || item.status === 'analyzing';
              const isMutating = mutatingId === item.id;
              const statusMeta = getStatusBadge(
                isAnalyzing ? 'analyzing' : item.status,
              );

              return (
                <Card key={item.id} variant="raised">
                  <CardContent className="py-5 flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-md bg-surface border border-border flex items-center justify-center shrink-0 text-accent-text">
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/resume/${item.id}`}
                              className="font-display text-base font-semibold text-foreground hover:text-accent-text transition-colors truncate"
                            >
                              {item.label}
                            </Link>
                            {item.isPrimary && (
                              <Badge variant="accent">
                                <Star className="h-3 w-3" aria-hidden="true" />
                                <span>Primary</span>
                              </Badge>
                            )}
                            <Badge variant={statusMeta.variant}>
                              {statusMeta.label}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                            <span className="truncate max-w-[240px]">
                              {item.file?.originalName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatBytes(item.file?.sizeBytes)}
                            </span>
                            {item.file?.pageCount && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {item.file.pageCount} page
                                  {item.file.pageCount === 1 ? '' : 's'}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>Uploaded {formatDate(item.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {item.latestAnalysis && (
                      <div className="rounded-md bg-surface border border-border-subtle px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted line-clamp-1 flex-1 min-w-[200px]">
                          {item.latestAnalysis.summary}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="neutral" className="capitalize">
                            {item.latestAnalysis.experienceLevel}
                          </Badge>
                          <span className="font-mono tabular-nums text-muted">
                            {item.latestAnalysis.detectedSkillsCount} skills
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.status === 'analyzed' ? (
                          <>
                            <Link to={`/resume/${item.id}`}>
                              <Button type="button" variant="primary" size="sm">
                                <span>View analysis</span>
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </Link>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isAnalyzing || isMutating}
                              onClick={() => handleAnalyzeClick(item.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Re-analyze</span>
                            </Button>
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={isAnalyzing}
                            disabled={isAnalyzing || isMutating}
                            onClick={() => handleAnalyzeClick(item.id)}
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {item.status === 'failed' ? 'Retry analysis' : 'Analyze'}
                            </span>
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isPrimary && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isMutating || isAnalyzing}
                            onClick={() => handleSetPrimary(item)}
                          >
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Set as primary</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => openRenameModal(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Rename</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={downloadingId === item.id}
                          disabled={downloadingId === item.id}
                          onClick={() => handleDownload(item)}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isMutating || isAnalyzing}
                          onClick={() => setDeleteTarget(item)}
                          className="text-danger-text hover:bg-danger-subtle"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename resume"
        description="Choose a clear label to identify this version (max 80 characters)."
        size="sm"
      >
        <form onSubmit={submitRename} className="flex flex-col gap-4" noValidate>
          <Input
            label="Label"
            value={renameValue}
            maxLength={80}
            error={renameError}
            onChange={(e) => {
              setRenameValue(e.target.value);
              if (renameError) setRenameError('');
            }}
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRenameTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={Boolean(renameTarget && mutatingId === renameTarget.id)}
            >
              Save label
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete resume?"
        description="This permanently deletes the stored file and its AI analysis."
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={Boolean(deleteTarget && mutatingId === deleteTarget.id)}
              onClick={confirmDelete}
            >
              Delete resume
            </Button>
          </>
        }
      >
        {deleteTarget && (
          <p className="text-sm text-muted leading-relaxed">
            Are you sure you want to delete{' '}
            <span className="font-medium text-foreground">{deleteTarget.label}</span>?
            {deleteTarget.isPrimary && resumes.length > 1
              ? ' Your most recent remaining resume will automatically become your primary resume.'
              : ''}
          </p>
        )}
      </Modal>
    </div>
  );
}
