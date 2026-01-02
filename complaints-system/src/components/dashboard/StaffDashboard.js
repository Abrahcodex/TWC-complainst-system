import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, Calendar, MapPin, MessageSquare, LogOut, Loader2, Printer, File, FileType, Download } from 'lucide-react';
import WelcomeBanner from '../common/WelcomeBanner';
import { sanitizeInput, isValidFileType, isValidFileSize } from '../../utils/security';
import { complaintService } from '../../services/complaintService';

function StaffDashboard() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('submit');
  // Live clock for tabs header
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pageSize: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  useEffect(() => {
    setPage(1);
  }, [search]);
  const [formData, setFormData] = useState({
    title: '',
    lodge: '',
    date: '',
    description: '',
    targetDepartment: ''
  });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [activeAttachmentIndex, setActiveAttachmentIndex] = useState(0);
  const [attachmentZoom] = useState(1);
  const [attachmentRotation] = useState(0);

  useEffect(() => {
    if (currentUser?.lodge) {
      setFormData(prev => ({ ...prev, lodge: currentUser.lodge }));
    }
  }, [currentUser?.lodge]);

  useEffect(() => {
    if (activeTab !== 'view') return;
    if (!currentUser) return;

    let cancelled = false;
    (async () => {
      try {
        const pageSize = pagination.pageSize || 10;
        
        const data = await complaintService.getComplaints({
          page,
          pageSize,
          search
        });
        
        if (cancelled) return;

        setComplaints(Array.isArray(data?.items) ? data.items : []);
        setPagination({
          total: data?.total || 0,
          page: data?.page || page,
          pageSize: data?.pageSize || pageSize,
          totalPages: data?.totalPages || 1
        });
      } catch {
        if (cancelled) return;
        setComplaints([]);
        setPagination({ total: 0, page: 1, pageSize: pagination.pageSize || 10, totalPages: 1 });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTab, currentUser, page, pagination.pageSize, search]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      // Validate required fields
      if (!formData.title || !formData.lodge || !formData.date || !formData.description || !formData.targetDepartment) {
        setError('Please fill in Title, Lodge/Camp, Date, Description, and Department');
        setLoading(false);
        return;
      }

      // Validate title length
      const titleTrimmed = formData.title.trim();
      if (titleTrimmed.length < 5) {
        setError('Title must be at least 5 characters');
        setLoading(false);
        return;
      }
      if (titleTrimmed.length > 200) {
        setError('Title must not exceed 200 characters');
        setLoading(false);
        return;
      }

      // Validate description length
      const descTrimmed = formData.description.trim();
      if (descTrimmed.length < 10) {
        setError('Description must be at least 10 characters');
        setLoading(false);
        return;
      }
      if (descTrimmed.length > 5000) {
        setError('Description must not exceed 5000 characters');
        setLoading(false);
        return;
      }

      // Validate date (cannot be in the future)
      const selectedDate = new Date(formData.date);
      const today = new Date();
      today.setHours(23, 59, 59, 999); // End of today
      if (selectedDate > today) {
        setError('Complaint date cannot be in the future');
        setLoading(false);
        return;
      }

      // Sanitize inputs
      const sanitizedTitle = sanitizeInput(titleTrimmed);
      const sanitizedDescription = sanitizeInput(descTrimmed);

      const fd = new FormData();
      fd.append('title', sanitizedTitle);
      fd.append('description', sanitizedDescription);
      fd.append('date', formData.date);
      fd.append('targetDepartment', formData.targetDepartment);

      (attachments || []).forEach((a) => {
        if (a?.file) fd.append('files', a.file, a.name || a.file.name);
      });

      await complaintService.createComplaint(fd);
      
      // Reset form
      setFormData({
        title: '',
        lodge: '',
        date: '',
        description: '',
        targetDepartment: ''
      });
      setAttachments([]);
      
      setMessage('Complaint submitted successfully!');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handlePrint = (complaint) => {
    if (!complaint) return;
    const printWin = window.open('', '_blank');
    if (!printWin) return;
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Complaint - ${complaint.title || ''}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
            h1 { font-size: 20px; margin: 0 0 16px; }
            .row { margin: 6px 0; }
            .label { font-weight: 600; width: 160px; display: inline-block; }
            .value { display: inline-block; }
            .section { margin-top: 16px; }
            .muted { color: #6B7280; }
            .badge { display:inline-block; padding: 2px 8px; border-radius: 9999px; background: #E5E7EB; }
            ul { margin: 6px 0 0 18px; }
          </style>
        </head>
        <body>
          <h1>Complaint Details</h1>
          <div class="row"><span class="label">Title:</span><span class="value">${complaint.title || '-'}</span></div>
          <div class="row"><span class="label">Date:</span><span class="value">${complaint.date ? new Date(complaint.date).toLocaleDateString() : '-'}</span></div>
          <div class="row"><span class="label">Company:</span><span class="value">${complaint.company || '-'}</span></div>
          <div class="row"><span class="label">Lodge/Camp:</span><span class="value">${complaint.lodge || '-'}</span></div>
          <div class="row"><span class="label">Staff Name:</span><span class="value">${complaint.staffName || '-'}</span></div>
          <div class="row"><span class="label">Target Department:</span><span class="value">${complaint.targetDepartment || '-'}</span></div>
          <div class="row"><span class="label">Status:</span><span class="value"><span class="badge">${complaint.status || '-'}</span></span></div>
          <div class="section"><div class="label">Description:</div><div class="value">${(complaint.description || '').replace(/</g,'&lt;')}</div></div>
          ${Array.isArray(complaint.attachments) && complaint.attachments.length ? `
            <div class="section">
              <div class="label">Attachments:</div>
              <div class="value">
                <ul>
                  ${complaint.attachments.map((a, i) => `<li>${a.name || 'attachment ' + (i+1)}</li>`).join('')}
                </ul>
              </div>
            </div>
          ` : ''}
          <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 250); };</script>
        </body>
      </html>`;
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  const handlePrintAttachment = (attachment, complaint) => {
    if (!attachment || !complaint) return;
    const isImage = attachment.type?.startsWith('image/');
    const isPDF = attachment.type === 'application/pdf';
    let content = '';
    const src = attachment.url;
    if (!src) return;
    if (isImage) {
      content = `<img src="${src}" style="max-width:100%;height:auto;" />`;
    } else if (isPDF) {
      content = `<iframe src="${src}" style="width:100%;height:100vh;border:0"></iframe>`;
    } else {
      const t = attachment.type || 'application/octet-stream';
      content = `<embed src="${src}" type="${t}" style="width:100%;height:100vh;border:0" />`;
    }

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Print Attachment - ${attachment.name}</title>
          <style>
            body { margin: 0; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          ${content}
        </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => { document.body.removeChild(iframe); }, 500);
  };

  // Calculate stats from all complaints, not just paginated ones
  const [stats, setStats] = useState({ total: 0, pending: 0, inProgress: 0, solved: 0 });
  
  useEffect(() => {
    if (!currentUser) {
      setStats({ total: 0, pending: 0, inProgress: 0, solved: 0 });
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const pageSize = 100;
        let pageNum = 1;
        let total = 0;
        let pending = 0;
        let inProgress = 0;
        let solved = 0;

        while (true) {
          const data = await complaintService.getComplaints({ page: pageNum, pageSize });
          if (cancelled) return;

          const items = Array.isArray(data?.items) ? data.items : [];
          total = data?.total || total;

          // eslint-disable-next-line no-loop-func
          items.forEach((c) => {
            const s = c?.status;
            if (s === 'Pending') pending += 1;
            else if (s === 'In Progress') inProgress += 1;
            else if (s === 'Solved') solved += 1;
          });

          const totalPages = data?.totalPages || 1;
          if (pageNum >= totalPages) break;
          pageNum += 1;
        }

        if (cancelled) return;
        setStats({ total, pending, inProgress, solved });
      } catch {
        if (cancelled) return;
        setStats({ total: 0, pending: 0, inProgress: 0, solved: 0 });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const totalCount = stats.total;
  const pendingCount = stats.pending;
  const inProgressCount = stats.inProgress;
  const solvedCount = stats.solved;

  // Removed unused CSV export function to satisfy ESLint warnings.

  const getStatusColor = (status) => {
    switch (status) {
      case 'Pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'In Progress':
        return 'bg-blue-100 text-blue-800';
      case 'Solved':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getResponses = (complaint) => {
    const responsesObj = complaint.responses || {};
    let allResponses = Object.values(responsesObj);
    
    // Include old format (hrResponse) if it exists and not already in responses
    if (complaint.hrResponse && !responsesObj['HR department']) {
      allResponses.push({
        text: complaint.hrResponse,
        department: 'HR department',
        respondedAt: complaint.hrRespondedAt || new Date().toISOString()
      });
    }
    
    return allResponses.sort((a, b) => new Date(b.respondedAt) - new Date(a.respondedAt));
  };

  const getUnseenCount = (complaint) => {
    const lastSeen = complaint.lodgeSeenAt ? new Date(complaint.lodgeSeenAt).getTime() : 0;
    const responses = getResponses(complaint);
    return responses.filter(r => new Date(r.respondedAt).getTime() > lastSeen).length;
  };

  const openResponsesModal = async (complaint) => {
    setSelectedComplaint(complaint);
    setShowResponsesModal(true);
    try {
      const data = await complaintService.markAsSeen(complaint.id);
      const seenAt = data?.lodgeSeenAt || new Date().toISOString();
      setComplaints((prev) => prev.map((c) => (c.id === complaint.id ? { ...c, lodgeSeenAt: seenAt } : c)));
      setSelectedComplaint((prev) => (prev && prev.id === complaint.id ? { ...prev, lodgeSeenAt: seenAt } : prev));
    } catch (_) {}
  };

  return (
    <div className="min-h-screen bg-gray-50">

      {/* Navigation Header */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-3 items-center h-16">
            <div className="flex items-center">
              <WelcomeBanner name={currentUser?.name || ''} role={currentUser?.role || ''} />
            </div>
            <div className="flex items-center justify-center space-x-3 flex-wrap">
              {/* Stats: Total, Pending, In Progress, Solved (always visible) */}
              <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm text-gray-700 mr-2">
                <span className="px-2 py-1 rounded bg-gray-100">Total: {totalCount}</span>
                <span className="px-2 py-1 rounded bg-yellow-100 text-yellow-800">Pending: {pendingCount}</span>
                <span className="px-2 py-1 rounded bg-blue-100 text-blue-800">In Progress: {inProgressCount}</span>
                <span className="px-2 py-1 rounded bg-green-100 text-green-800">Solved: {solvedCount}</span>
              </div>

              {/* Search field */}
              <div className="flex items-center">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search complaints..."
                  className="w-48 sm:w-64 border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B]"
                />
              </div>

              {/* Export and Reset removed per request */}

              {/* Company/Lodge and Logout */}
              <span className="text-xs sm:text-sm text-gray-500">
                {currentUser?.company || ''} - {currentUser?.lodge || ''}
              </span>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-4 py-2 rounded-md text-xs sm:text-sm font-medium text-white"
                style={{backgroundColor: '#6A715B'}}
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {/* Tab Navigation with live clock */}
        <div className="border-b border-gray-200 mb-6">
          <div className="-mb-px flex items-center justify-between">
            <nav className="flex space-x-8">
              <button
                onClick={() => setActiveTab('submit')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'submit'
                    ? 'border-2'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                style={{
                  borderColor: activeTab === 'submit' ? '#6A715B' : 'transparent',
                  color: activeTab === 'submit' ? '#6A715B' : 'inherit'
                }}
              >
                <Plus className="w-4 h-4 inline mr-2" />
                Submit New Complaint
              </button>
              <button
                onClick={() => setActiveTab('view')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'view'
                    ? 'border-2'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                style={{
                  borderColor: activeTab === 'view' ? '#6A715B' : 'transparent',
                  color: activeTab === 'view' ? '#6A715B' : 'inherit'
                }}
              >
                <FileText className="w-4 h-4 inline mr-2" />
                View Complaints
              </button>
            </nav>
            <div className="text-xl font-bold text-gray-800 font-mono" aria-label="Clock">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
            </div>
          </div>
        </div>

        {/* Submit Complaint Tab */}
        {activeTab === 'submit' && (
          <div className="bg-white shadow rounded-lg p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-medium text-gray-900">Submit New Complaint</h2>
            </div>
            
            {message && (
              <div className={`mb-4 p-4 rounded-md ${
                message.includes('successfully') 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-red-100 text-red-700'
              }`}>
                {message}
              </div>
            )}
            {error && (
              <div className="mb-4 p-4 rounded-md bg-red-100 text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="title" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Title
                </label>
                <input
                  type="text"
                  id="title"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  maxLength={200}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  placeholder="Enter complaint title (max 200 characters)"
                />
                {formData.title.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">{formData.title.length}/200 characters</p>
                )}
              </div>

              <div>
                <label htmlFor="lodge" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  Lodge/Camp
                </label>
                <input
                  type="text"
                  id="lodge"
                  name="lodge"
                  value={formData.lodge}
                  onChange={handleChange}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  placeholder="Enter lodge name"
                  
                />
              </div>

              <div>
                <label htmlFor="date" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Date
                </label>
                <input
                  type="date"
                  id="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  max={new Date().toISOString().split('T')[0]}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="targetDepartment" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  Target Department <span className="text-red-500">*</span>
                </label>
                <input
                  id="targetDepartment"
                  name="targetDepartment"
                  type="text"
                  value={formData.targetDepartment}
                  onChange={handleChange}
                  className="mt-1 block w-full px-3 py-2 text-base border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm rounded-md disabled:bg-gray-100 disabled:cursor-not-allowed"
                  placeholder="Enter target department"
                />
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Description
                </label>
                <textarea
                  id="description"
                  name="description"
                  rows={4}
                  value={formData.description}
                  onChange={handleChange}
                  maxLength={5000}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  placeholder="Describe your complaint in detail... (max 5000 characters)"
                />
                {formData.description.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">{formData.description.length}/5000 characters</p>
                )}
                {/* Attach files using native input (Choose File button style) */}
                <div className="mt-3">
                  <label htmlFor="attachments" className="block text-sm font-medium text-gray-700">Attachments</label>
                  <input
                    id="attachments"
                    type="file"
                    multiple
                    className="text-sm"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (!files.length) return;

                      // Validate files
                      const validFiles = [];
                      const invalidFiles = [];
                      
                      for (const file of files) {
                        if (!isValidFileType(file)) {
                          invalidFiles.push(`${file.name} - Invalid file type`);
                          continue;
                        }
                        if (!isValidFileSize(file, 10)) {
                          invalidFiles.push(`${file.name} - File too large (max 10MB)`);
                          continue;
                        }
                        validFiles.push(file);
                      }

                      if (invalidFiles.length > 0) {
                        setError(`Invalid files: ${invalidFiles.join(', ')}`);
                        setTimeout(() => setError(''), 5000);
                      }

                      if (validFiles.length === 0) {
                        e.target.value = '';
                        return;
                      }

                      // Check total attachment size (max 50MB total)
                      const totalSize = validFiles.reduce((sum, file) => sum + file.size, 0);
                      const existingSize = attachments.reduce((sum, att) => sum + (att.size || 0), 0);
                      if (totalSize + existingSize > 50 * 1024 * 1024) {
                        setError('Total attachment size cannot exceed 50MB');
                        setTimeout(() => setError(''), 5000);
                        e.target.value = '';
                        return;
                      }

                      try {
                        const items = validFiles.map((file) => ({
                          file,
                          name: sanitizeInput(file.name),
                          type: file.type,
                          size: file.size
                        }));
                        setAttachments((prev) => [...prev, ...items]);
                        if (validFiles.length > 0 && invalidFiles.length === 0) {
                          setMessage(`${validFiles.length} file(s) added successfully`);
                          setTimeout(() => setMessage(''), 3000);
                        }
                      } catch (err) {
                        setError('Failed to add some files');
                      }
                      e.target.value = '';
                    }}
                  />
                  {attachments.length > 0 && (
                    <p className="text-xs text-gray-600 mt-1">{attachments.length} file(s) selected</p>
                  )}
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading}
                  className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  style={{backgroundColor: '#6A715B'}}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Complaint'
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* View Complaints Tab */}
        {activeTab === 'view' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900">Your Complaints</h2>
            </div>
            
            <div className="overflow-x-auto">
              {complaints.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-500">No complaints submitted yet.</p>
                </div>
              ) : (
                <>
                {/* Mobile cards */}
                <div className="block sm:hidden">
                  {complaints
                    .filter((c) => {
                      const q = (search || '').toLowerCase();
                      if (!q) return true;
                      const fields = [c.title, c.description, c.status, c.company, c.lodge, c.targetDepartment];
                      return fields
                        .filter(Boolean)
                        .map((v) => String(v).toLowerCase())
                        .join(' ')
                        .includes(q);
                    })
                    .map((complaint) => {
                      const responses = getResponses(complaint);
                      const unseen = getUnseenCount(complaint);
                      return (
                        <div key={complaint.id} className="p-4 border-b">
                          <div className="text-sm font-medium text-gray-900">{complaint.title}</div>
                          <div className="text-xs text-gray-600">{new Date(complaint.date).toLocaleDateString()} • {complaint.company} • {complaint.lodge}</div>
                          <div className="mt-1 text-xs text-gray-700">Dept: {complaint.targetDepartment || '—'}</div>
                          <div className="mt-2 text-sm text-gray-900 whitespace-pre-wrap break-words">{complaint.description}</div>
                          <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                            <span className={`inline-flex px-2 py-1 text-[11px] font-semibold rounded-full ${getStatusColor(complaint.status)}`}>{complaint.status}</span>
                            <div className="flex items-center gap-2 flex-wrap">
                              {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => { setSelectedComplaint(complaint); setActiveAttachmentIndex(0); setShowAttachmentModal(true); }}
                                  className="text-xs border border-gray-300 rounded px-2 py-1 text-purple-700 hover:bg-purple-50"
                                >
                                  Preview
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrint(complaint)}
                                className="text-xs border border-gray-300 rounded px-2 py-1"
                              >
                                <Printer className="w-3 h-3 inline mr-1" />
                                Print
                              </button>
                              <button
                                type="button"
                                onClick={() => openResponsesModal(complaint)}
                                className="text-xs border border-gray-300 rounded px-2 py-1"
                              >
                                Responses {unseen > 0 ? `(${unseen})` : `(${responses.length})`}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
                {/* Desktop table */}
                <table className="hidden sm:table min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Title
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Company
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Lodge/Camp
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Department
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Description
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Attachments
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        HR Response
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Responses
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {complaints
                      .filter((c) => {
                        const q = (search || '').toLowerCase();
                        if (!q) return true;
                        const fields = [c.title, c.description, c.status, c.company, c.lodge, c.targetDepartment];
                        return fields
                          .filter(Boolean)
                          .map((v) => String(v).toLowerCase())
                          .join(' ')
                          .includes(q);
                      })
                      .map((complaint) => {
                        const responses = getResponses(complaint);
                        const unseen = getUnseenCount(complaint);
                        return (
                          <tr key={complaint.id}>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {new Date(complaint.date).toLocaleDateString()}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900">{complaint.title}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {complaint.company || '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {complaint.lodge || '—'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {complaint.targetDepartment || '—'}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900 max-w-xs truncate">
                              {complaint.description}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(complaint.status)}`}>
                                {complaint.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => { setSelectedComplaint(complaint); setActiveAttachmentIndex(0); setShowAttachmentModal(true); }}
                                  className="inline-flex items-center gap-1 text-xs text-purple-700 hover:text-purple-900 hover:underline"
                                >
                                  <span className="px-2 py-0.5 rounded bg-gray-100">{complaint.attachments.length}</span>
                                  file(s) - Preview
                                </button>
                              ) : '—'}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900 align-top">
                              {(() => {
                                const dept = complaint.targetDepartment;
                                // Check for response in new format (responses[department])
                                let resp = complaint.responses && dept ? complaint.responses[dept] : null;
                                // Fallback to old format (hrResponse) if new format doesn't exist
                                if (!resp && complaint.hrResponse) {
                                  resp = {
                                    text: complaint.hrResponse,
                                    department: 'HR department',
                                    respondedAt: complaint.hrRespondedAt || new Date().toISOString()
                                  };
                                }
                                const text = resp && resp.text ? resp.text : '';
                                return text ? (
                                  <p className="whitespace-pre-wrap break-words max-w-md">{text}</p>
                                ) : (
                                  <p className="text-gray-400">No response yet</p>
                                );
                              })()}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              <button
                                type="button"
                                onClick={() => openResponsesModal(complaint)}
                                className="inline-flex items-center px-3 py-1 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                              >
                                <MessageSquare className="w-4 h-4 mr-1" />
                                {unseen > 0 ? `${unseen} new` : `${responses.length} total`}
                              </button>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePrint(complaint)}
                                  className="inline-flex items-center px-3 py-1 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                                >
                                  <Printer className="w-3 h-3 mr-1" />
                                  Print
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
                {/* Pagination Controls - Always visible */}
                <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-between shadow-sm">
                  <div className="text-sm font-medium text-gray-700">
                    Showing {((pagination.page - 1) * pagination.pageSize) + 1} to {Math.min(pagination.page * pagination.pageSize, pagination.total)} of {pagination.total} complaints
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      style={{ 
                        backgroundColor: pagination.page === 1 ? '#9CA3AF' : '#6A715B'
                      }}
                      onClick={() => setPage(Math.max(1, pagination.page - 1))}
                      disabled={pagination.page === 1}
                      onMouseEnter={(e) => {
                        if (pagination.page > 1) {
                          e.target.style.backgroundColor = '#5A604B';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (pagination.page > 1) {
                          e.target.style.backgroundColor = '#6A715B';
                        }
                      }}
                    >
                      ← Prev
                    </button>
                    <span className="text-sm font-medium text-gray-700">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      style={{ 
                        backgroundColor: pagination.page === pagination.totalPages ? '#9CA3AF' : '#6A715B'
                      }}
                      onClick={() => setPage(Math.min(pagination.totalPages, pagination.page + 1))}
                      disabled={pagination.page === pagination.totalPages}
                      onMouseEnter={(e) => {
                        if (pagination.page < pagination.totalPages) {
                          e.target.style.backgroundColor = '#5A604B';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (pagination.page < pagination.totalPages) {
                          e.target.style.backgroundColor = '#6A715B';
                        }
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          </div>
        )}
      </div>
      {showResponsesModal && selectedComplaint && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">Responses for: {selectedComplaint.title}</h3>
              <button
                onClick={() => {
                  setShowResponsesModal(false);
                  setSelectedComplaint(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            {getResponses(selectedComplaint).length === 0 ? (
              <p className="text-sm text-gray-600">No responses yet.</p>
            ) : (
              <div className="space-y-3">
                {getResponses(selectedComplaint).map((resp, idx) => (
                  <div key={idx} className="p-3 bg-gray-50 rounded border">
                    <div className="text-sm text-gray-700">
                      <span className="font-medium">{resp.department}</span> • {new Date(resp.respondedAt).toLocaleString()}
                    </div>
                    <div className="mt-2 text-sm text-gray-900 whitespace-pre-wrap">{resp.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attachment Preview Modal */}
      {showAttachmentModal && selectedComplaint && Array.isArray(selectedComplaint.attachments) && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-6 mx-auto p-5 border w-[1100px] max-w-[98vw] shadow-lg rounded-md bg-white">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-lg font-medium text-gray-900">Attachments ({selectedComplaint.attachments.length})</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePrintAttachment(selectedComplaint.attachments[activeAttachmentIndex], selectedComplaint)}
                  disabled={!selectedComplaint.attachments || selectedComplaint.attachments.length === 0}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-xs disabled:opacity-50"
                >
                  Print
                </button>
                <button onClick={() => setShowAttachmentModal(false)} className="text-gray-600 hover:text-gray-900">✕</button>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-1/3 max-h-[78vh] overflow-auto border rounded">
                <ul className="divide-y divide-gray-200">
                  {selectedComplaint.attachments.map((att, idx) => (
                    <li key={idx} className={`p-2 text-sm cursor-pointer ${idx === activeAttachmentIndex ? 'bg-gray-100' : ''}`} onClick={() => setActiveAttachmentIndex(idx)}>
                      <div className="flex items-center justify-between">
                        <span className="truncate mr-2">{att.name || `Attachment ${idx+1}`}</span>
                        <a
                          href={att.url}
                          download={att.name || `attachment-${idx+1}`}
                          className="text-blue-600 hover:underline ml-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Download
                        </a>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">{att.type || 'file'} {att.size ? `• ${(att.size/1024).toFixed(1)} KB` : ''}</div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex-1 min-h-[78vh] border rounded flex items-center justify-center bg-gray-50">
                {(() => {
                  const att = selectedComplaint.attachments[activeAttachmentIndex];
                  if (!att) return null;
                  const type = att.type || '';
                  const style = {
                    transform: `scale(${attachmentZoom}) rotate(${attachmentRotation}deg)`,
                    transition: 'transform 0.2s ease-in-out'
                  };

                  if (type.startsWith('image/')) {
                    return (
                      <div className="p-4">
                        <img 
                          src={att.url} 
                          alt={att.name || 'attachment'} 
                          style={style}
                          className="max-h-full max-w-full object-contain shadow-lg rounded"
                        />
                      </div>
                    );
                  }
                  
                  if (type === 'application/pdf') {
                    return (
                      <div className="w-full h-full p-4">
                        <iframe 
                          title={att.name || 'attachment'} 
                          src={att.url} 
                          className="w-full h-full border-0 rounded shadow-lg"
                          style={attachmentZoom !== 1 ? style : {}}
                        />
                      </div>
                    );
                  }
                  
                  if (type.startsWith('text/')) {
                    return (
                      <div className="p-8 max-w-4xl">
                        <div className="bg-white rounded-lg shadow-lg p-6" style={style}>
                          <div className="text-sm text-gray-800 whitespace-pre-wrap font-mono">
                            <div className="text-center text-gray-500">
                              <FileType className="w-16 h-16 mx-auto mb-4" />
                              <p>Text file preview</p>
                              <p className="text-xs mt-2">Download to view full content</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  
                  return (
                    <div className="text-center p-8">
                      <div className="bg-white rounded-lg shadow-lg p-8 max-w-md mx-auto">
                        <File className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                        <h3 className="text-lg font-medium text-gray-900 mb-2">
                          {att.name || 'Unknown File'}
                        </h3>
                        <p className="text-sm text-gray-600 mb-4">
                          Preview not available for this file type
                        </p>
                        <div className="text-xs text-gray-500 space-y-1">
                          <div>Type: {att.type || 'Unknown'}</div>
                          {att.size && <div>Size: {(att.size / 1024).toFixed(1)} KB</div>}
                        </div>
                        <div className="mt-6 space-x-3">
                          <a
                            href={att.url}
                            download={att.name || `attachment-${activeAttachmentIndex + 1}`}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-md"
                            style={{backgroundColor: '#6A715B'}}
                          >
                            <Download className="w-4 h-4" />
                            Download File
                          </a>
                          <button
                            onClick={() => handlePrintAttachment(att, selectedComplaint)}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-md"
                          >
                            <Printer className="w-4 h-4" />
                            Print Details
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default StaffDashboard;
