// ---- Global Variables ----
var categories = [];
var videos = [];
var currentFilter = 'all';
var API_BASE = '';
var pendingVideoFileData = null;
var pendingThumbFile = null;
var deleteTargetId = null;

var DEFAULT_CATS = ['&#39118;&#26223;', '&#20154;&#29289;', '&#22478;&#24066;', '&#21019;&#24847;', '&#20854;&#20182;'];

// Element references
var filterBar = document.getElementById('filterBar');
var videoGrid = document.getElementById('videoGrid');
var videoCount = document.getElementById('videoCount');
var emptyState = document.getElementById('emptyState');
var catList = document.getElementById('catList');
var catCount = document.getElementById('catCount');
var catNewName = document.getElementById('catNewName');
var catModal = document.getElementById('catModal');
var editModal = document.getElementById('editModal');
var editForm = document.getElementById('editForm');
var editId = document.getElementById('editId');
var editTitle = document.getElementById('editTitle');
var editCategory = document.getElementById('editCategory');
var editUrl = document.getElementById('editUrl');
var editFile = document.getElementById('editFile');
var editDesc = document.getElementById('editDesc');
var editSubmitBtn = document.getElementById('editSubmitBtn');
var editModalTitle = document.getElementById('editModalTitle');
var urlPanel = document.getElementById('urlPanel');
var filePanel = document.getElementById('filePanel');
var playerModal = document.getElementById('playerModal');
var videoPlayer = document.getElementById('videoPlayer');
var playerTitle = document.getElementById('playerTitle');
var playerDesc = document.getElementById('playerDesc');
var deleteModal = document.getElementById('deleteModal');
var deleteTitleEl = document.getElementById('deleteTitle');

// ---- Hybrid Data Layer (server + localStorage fallback) ----
var LS_PREFIX = 'portfolio_';
function ls(k) { return LS_PREFIX + k; }

// Try server API first, fall back to localStorage
function tryFetch(method, path, body) {
  var opts = { method: method, headers: {} };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  return fetch(path, opts).then(function(r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  });
}

function apiGet(path) {
  return tryFetch('GET', path).catch(function() {
    if (path === '/api/categories') return JSON.parse(localStorage.getItem(ls('cats')) || '[]');
    if (path === '/api/videos') return JSON.parse(localStorage.getItem(ls('vids')) || '[]');
    throw new Error('Unknown');
  });
}

function apiPost(path, data) {
  // Update localStorage immediately
  if (data && data.name && path === '/api/categories') {
    var c = JSON.parse(localStorage.getItem(ls('cats')) || '[]');
    if (c.indexOf(data.name) === -1) c.push(data.name);
    localStorage.setItem(ls('cats'), JSON.stringify(c));
  }
  if (data && data.name && path === '/api/categories/del') {
    var c = JSON.parse(localStorage.getItem(ls('cats')) || '[]');
    c = c.filter(function(x) { return x !== data.name; });
    localStorage.setItem(ls('cats'), JSON.stringify(c));
  }
  if (data && data.oldName && path === '/api/categories/rename') {
    var c = JSON.parse(localStorage.getItem(ls('cats')) || '[]');
    var idx = c.indexOf(data.oldName);
    if (idx !== -1) c[idx] = data.newName;
    localStorage.setItem(ls('cats'), JSON.stringify(c));
    var v = JSON.parse(localStorage.getItem(ls('vids')) || '[]');
    for (var i = 0; i < v.length; i++) { if (v[i].category === data.oldName) v[i].category = data.newName; }
    localStorage.setItem(ls('vids'), JSON.stringify(v));
  }
  if (path === '/api/videos' && data) {
    var v = JSON.parse(localStorage.getItem(ls('vids')) || '[]');
    if (!data.id) { data.id = 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); v.push(data); }
    else { var i = v.findIndex(function(x) { return x.id === data.id; }); if (i !== -1) v[i] = data; else v.push(data); }
    localStorage.setItem(ls('vids'), JSON.stringify(v));
  }
  if (path === '/api/upload-base64') { return Promise.resolve({url: data.data}); }
  // Try server sync in background (don't wait for it)
  var p = tryFetch('POST', path, data).catch(function() { return null; });
  // Return the local data immediately
  if (path === '/api/categories' || path === '/api/categories/del' || path === '/api/categories/rename') {
    return Promise.resolve(JSON.parse(localStorage.getItem(ls('cats')) || '[]'));
  }
  if (path === '/api/videos') { return Promise.resolve(data); }
  return p;
}

function apiPut(path, data) {
  if (path === '/api/videos' && data) {
    var v = JSON.parse(localStorage.getItem(ls('vids')) || '[]');
    var i = v.findIndex(function(x) { return x.id === data.id; });
    if (i !== -1) v[i] = data;
    localStorage.setItem(ls('vids'), JSON.stringify(v));
  }
  tryFetch('PUT', path, data).catch(function() {});
  return Promise.resolve(data);
}

function apiDelete(path) {
  if (path.indexOf('/api/videos/') === 0) {
    var id = path.replace('/api/videos/', '');
    var v = JSON.parse(localStorage.getItem(ls('vids')) || '[]');
    v = v.filter(function(x) { return x.id !== id; });
    localStorage.setItem(ls('vids'), JSON.stringify(v));
  }
  tryFetch('DELETE', path).catch(function() {});
  return Promise.resolve({success: true});
}

// ---- Init ----
async function init() {
  await loadCategories();
  await loadVideos();
  renderFilterBar();
  populateCategoryDropdown();
  renderAll();
  initScrollProgress();
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      if (playerModal.classList.contains('active')) closePlayer();
      else if (editModal.classList.contains('active')) closeEditModal();
      else if (catModal.classList.contains('active')) closeCatModal();
      else if (deleteModal.classList.contains('active')) closeDeleteModal();
    }
  });
}

// ---- Categories ----
async function loadCategories() {
  try { categories = await apiGet('/api/categories'); }
  catch(e) { categories = DEFAULT_CATS.slice(); }
}
function renderFilterBar() {
  var html = '<button class="filter-btn active" data-category="all">&#20840;&#37096;</button>';
  for (var i = 0; i < categories.length; i++) {
    html += '<button class="filter-btn" data-category="' + categories[i] + '">' + categories[i] + '</button>';
  }
  filterBar.innerHTML = html;
  var btns = filterBar.querySelectorAll('.filter-btn');
  for (var i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function(e) {
      for (var j = 0; j < btns.length; j++) btns[j].classList.remove('active');
      this.classList.add('active');
      currentFilter = this.dataset.category;
      renderAll();
    });
  }
}
function populateCategoryDropdown() {
  editCategory.innerHTML = '';
  for (var i = 0; i < categories.length; i++) {
    var opt = document.createElement('option');
    opt.value = categories[i];
    opt.textContent = categories[i];
    editCategory.appendChild(opt);
  }
  if (editCategory.options.length > 0) editCategory.selectedIndex = 0;
}
function openCatModal() {
  renderCatList();
  catModal.classList.add('active');
}
function closeCatModal() {
  catModal.classList.remove('active');
  catNewName.value = '';
}
function renderCatList() {
  catList.innerHTML = '';
  catCount.textContent = '\u5171 ' + categories.length + ' \u4e2a\u5206\u7c7b';
  for (var i = 0; i < categories.length; i++) {
    (function(idx) {
      var name = categories[idx];
      var div = document.createElement('div');
      div.className = 'cat-item';
      div.innerHTML = '<input class="cat-name" value="' + name + '" maxlength="20">' +
        '<button class="cat-delete-btn" title="\u5220\u9664\u5206\u7c7b"><i class="fas fa-times"></i></button>';
      var input = div.querySelector('.cat-name');
      var delBtn = div.querySelector('.cat-delete-btn');
      input.addEventListener('change', async function() {
        var v = this.value.trim();
        if (!v || v === categories[idx]) return;
        var oldName = categories[idx];
        categories = await apiPost('/api/categories/rename', {oldName: oldName, newName: v});
        renderFilterBar();
        populateCategoryDropdown();
        renderAll();
        renderCatList();
        showToast('\u5206\u7c7b\u5df2\u66f4\u540d\u4e3a\u300c' + v + '\u300d');
      });
      delBtn.addEventListener('click', async function() {
        if (categories.length <= 1) { showToast('\u81f3\u5c11\u4fdd\u7559\u4e00\u4e2a\u5206\u7c7b'); return; }
        categories = await apiPost('/api/categories/del', {name: categories[idx]});
        renderFilterBar();
        populateCategoryDropdown();
        if (currentFilter === categories[idx]) currentFilter = 'all';
        renderAll();
        renderCatList();
        showToast('\u5206\u7c7b\u5df2\u5220\u9664');
      });
      catList.appendChild(div);
    })(i);
  }
}
async function addCategory() {
  var name = catNewName.value.trim();
  if (!name) return;
  categories = await apiPost('/api/categories', {name: name});
  renderFilterBar();
  populateCategoryDropdown();
  renderCatList();
  renderAll();
  catNewName.value = '';
  showToast('\u5206\u7c7b\u300c' + name + '\u300d\u5df2\u6dfb\u52a0');
}
catNewName.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') addCategory();
});
// ---- Videos Persistence ----
async function loadVideos() {
  try { videos = await apiGet('/api/videos'); }
  catch(e) { videos = []; }
}
// ---- First Frame Capture ----
function captureFirstFrame(videoUrl) {
  return new Promise(function(resolve) {
    var video = document.createElement('video');
    video.setAttribute('crossorigin', 'anonymous');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;
    var timeout = setTimeout(function() { video.remove(); resolve(null); }, 15000);
    video.addEventListener('loadeddata', function() { video.currentTime = 0.1; });
    video.addEventListener('seeked', function() {
      clearTimeout(timeout);
      try {
        var canvas = document.createElement('canvas');
        canvas.width = 640; canvas.height = 360;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, 640, 360);
        var dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        video.remove();
        resolve(dataUrl);
      } catch (e) { video.remove(); resolve(null); }
    });
    video.addEventListener('error', function() { clearTimeout(timeout); video.remove(); resolve(null); });
    video.load();
  });
}
// ---- Render ----
function renderAll() {
  var filtered = getFilteredVideos();
  renderGrid(filtered);
  updateCount(filtered.length);
  toggleEmptyState(filtered.length === 0);
}
function getFilteredVideos() {
  if (currentFilter === 'all') return videos;
  var result = [];
  for (var i = 0; i < videos.length; i++) {
    if (videos[i].category === currentFilter) result.push(videos[i]);
  }
  return result;
}
function renderGrid(filtered) {
  var html = '';
  for (var i = 0; i < filtered.length; i++) {
    var v = filtered[i];
    var thumbSrc = v.capturedThumb || v.thumbnail || '';
    if (!thumbSrc) {
      thumbSrc = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22640%22 height=%22360%22%3E%3Crect fill=%22%23111827%22 width=%22640%22 height=%22360%22/%3E%3Ctext fill=%22%2364748b%22 font-family=%22sans-serif%22 font-size=%2220%22 x=%22220%22 y=%22195%22%3E&#26242;&#26080;&#23553;&#38754;%3C/text%3E%3C/svg%3E';
    }
    html += '<div class="video-card" data-id="' + v.id + '" onclick="openPlayer(\'' + v.id + '\')">';
    html += '<div class="video-thumb-wrap">';
    html += '<img class="video-thumb" src="' + thumbSrc + '" alt="' + v.title + '" loading="lazy">';
    html += '<div class="video-play-overlay"><i class="fas fa-play-circle"></i></div>';
    html += '</div>';
    html += '<div class="video-card-actions" onclick="event.stopPropagation()">';
    html += '<button class="edit-btn" title="&#32534;&#36753;" onclick="openEditModal(\'' + v.id + '\')"><i class="fas fa-pen"></i></button>';
    html += '<button class="delete-btn" title="&#21024;&#38500;" onclick="openDeleteModal(\'' + v.id + '\')"><i class="fas fa-trash"></i></button>';
    html += '</div>';
    html += '<div class="video-info">';
    html += '<span class="video-category">' + (v.category || '') + '</span>';
    html += '<h3>' + (v.title || '') + '</h3>';
    html += '<p>' + (v.description || '&#26242;&#26080;&#31616;&#20171;') + '</p>';
    html += '</div></div>';
  }
  videoGrid.innerHTML = html;
}
function updateCount(count) {
  videoCount.textContent = '\u5171 ' + count + ' \u4e2a\u89c6\u9891';
}
function toggleEmptyState(isEmpty) {
  emptyState.style.display = isEmpty ? 'block' : 'none';
  videoGrid.style.display = isEmpty ? 'none' : 'grid';
}
function scrollToGallery() {
  document.getElementById('gallery').scrollIntoView({ behavior: 'smooth' });
}
// ---- Player ----
function openPlayer(id) {
  for (var i = 0; i < videos.length; i++) {
    if (videos[i].id === id) {
      var src = videos[i].url;
      if (src) { videoPlayer.src = src; }
      else { showToast('\u89c6\u9891\u94fe\u63a5\u4e0d\u53ef\u7528'); return; }
      playerTitle.textContent = videos[i].title;
      playerDesc.textContent = videos[i].description || '\u6682\u65e0\u7b80\u4ecb';
      playerModal.classList.add('active');
      videoPlayer.load();
      videoPlayer.play()['catch'](function(){});
      return;
    }
  }
}
function closePlayer() {
  videoPlayer.pause();
  videoPlayer.src = '';
  playerModal.classList.remove('active');
}
playerModal.addEventListener('click', function(e) {
  if (e.target === playerModal) closePlayer();
});
// ---- Source Tab Switching ----
function switchSourceTab(tab) {
  var tabs = document.querySelectorAll('.source-tab');
  for (var i = 0; i < tabs.length; i++) tabs[i].classList.remove('active');
  document.querySelector('.source-tab[data-source="' + tab + '"]').classList.add('active');
  if (tab === 'url') { urlPanel.style.display = ''; filePanel.style.display = 'none'; }
  else { urlPanel.style.display = 'none'; filePanel.style.display = ''; }
}
// ---- File Selection ----
function handleVideoFileSelect(e) {
  var file = e.target.files[0];
  if (!file) return clearVideoFile();
  document.getElementById('videoFileInfo').style.display = 'flex';
  document.querySelector('.file-drop-zone').style.display = 'none';
  document.getElementById('videoFileName').textContent = file.name + ' (' + formatFileSize(file.size) + ')';
  // Use createObjectURL for instant access (no async file reading needed)
  var objUrl = URL.createObjectURL(file);
  pendingVideoFileData = { name: file.name, dataUrl: objUrl, isObjectUrl: true };
}
function clearVideoFile() {
  pendingVideoFileData = null;
  editFile.value = '';
  document.getElementById('videoFileInfo').style.display = 'none';
  document.querySelector('.file-drop-zone').style.display = 'block';
}
function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}
// ---- Add / Edit ----
function openAddModal() {
  editModalTitle.textContent = '\u6dfb\u52a0\u89c6\u9891';
  editSubmitBtn.textContent = '\u6dfb\u52a0';
  editForm.reset();
  editId.value = '';
  clearVideoFile();
  switchSourceTab('url');
  populateCategoryDropdown();
  editModal.classList.add('active');
}
function openEditModal(id) {
  for (var i = 0; i < videos.length; i++) {
    if (videos[i].id === id) {
      var v = videos[i];
      editModalTitle.textContent = '\u7f16\u8f91\u89c6\u9891';
      editSubmitBtn.textContent = '\u4fdd\u5b58\u4fee\u6539';
      editId.value = v.id;
      editTitle.value = v.title;
      populateCategoryDropdown();
      editCategory.value = v.category;
      editDesc.value = v.description || '';
      if (v.fileId) {
        switchSourceTab('file');
        editUrl.value = '';
        document.querySelector('.file-drop-zone').style.display = 'none';
        document.getElementById('videoFileInfo').style.display = 'flex';
        document.getElementById('videoFileName').textContent = v.fileName || '\u672c\u5730\u89c6\u9891\u6587\u4ef6';
      } else {
        switchSourceTab('url');
        editUrl.value = v.url || '';
        clearVideoFile();
      }
      editModal.classList.add('active');
      return;
    }
  }
}
function closeEditModal() {
  editModal.classList.remove('active');
  editForm.reset();
  clearVideoFile();
}
async function saveVideo(e) {
  e.preventDefault();
  var title = editTitle.value.trim();
  if (!title) { showToast('\u8bf7\u8f93\u5165\u89c6\u9891\u6807\u9898'); return; }
  var id = editId.value;
  var activeTab = document.querySelector('.source-tab.active');
  var isRemote = activeTab ? activeTab.dataset.source === 'url' : true;
  var url = editUrl.value.trim();
  var fileName = null;
  var needCapture = false;
  var captureSrc = null;
  if (isRemote) {
    if (!url) { showToast('\u8bf7\u8f93\u5165\u89c6\u9891\u94fe\u63a5'); return; }
    captureSrc = url;
    needCapture = true;
  } else {
    if (pendingVideoFileData) {
      fileName = pendingVideoFileData.name;
      // Directly use the object URL / data URL without server upload
      url = pendingVideoFileData.dataUrl;
      captureSrc = pendingVideoFileData.dataUrl;
      needCapture = true;
      pendingVideoFileData = null;
    } else if (id) {
      for (var i = 0; i < videos.length; i++) {
        if (videos[i].id === id) {
          url = videos[i].url || '';
          break;
        }
      }
      if (!url) { showToast('\u672a\u627e\u5230\u89c6\u9891\u6570\u636e'); return; }
    } else {
      showToast('\u8bf7\u9009\u62e9\u89c6\u9891\u6587\u4ef6'); return;
    }
  }
  var data = {
    id: id || ('v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8)),
    title: title,
    category: editCategory.value,
    url: url,
    description: editDesc.value.trim(),
    fileName: fileName,
    capturedThumb: null
  };
  try {
    if (id) { await apiPut('/api/videos', data); }
    else { await apiPost('/api/videos', data); }
    videos = await apiGet('/api/videos');
    renderAll();
    closeEditModal();
    showToast('\u89c6\u9891\u300c' + data.title + '\u300d\u5df2\u4fdd\u5b58');
  } catch(e) {
    showToast('\u4fdd\u5b58\u5931\u8d25\uff1a' + e.message);
    return;
  }
  // Capture thumbnail in background (after save)
  if (needCapture && captureSrc) {
    var cap = captureFirstFrame(captureSrc);
    cap.then(function(captured) {
      if (captured) {
        try {
          var savedVids = JSON.parse(localStorage.getItem(ls('vids')) || '[]');
          for (var i = 0; i < savedVids.length; i++) {
            if (savedVids[i].id === data.id) {
              savedVids[i].capturedThumb = captured;
              localStorage.setItem(ls('vids'), JSON.stringify(savedVids));
              break;
            }
          }
        } catch(e) {}
      }
    });
  }
}
// ---- Delete ----
function openDeleteModal(id) {
  deleteTargetId = id;
  for (var i = 0; i < videos.length; i++) {
    if (videos[i].id === id) { deleteTitleEl.textContent = videos[i].title; break; }
  }
  deleteModal.classList.add('active');
}
function closeDeleteModal() {
  deleteModal.classList.remove('active');
  deleteTargetId = null;
}
async function confirmDelete() {
  if (!deleteTargetId) return;
  await apiDelete('/api/videos/' + deleteTargetId);
  videos = await apiGet('/api/videos');
  renderAll();
  closeDeleteModal();
  showToast('\u89c6\u9891\u5df2\u5220\u9664');
}
// ---- QR Code ----
function generateQR() {
  var canvas = document.getElementById('qrCanvas');
  if (!canvas) return;
  try {
    if (typeof QRCode !== 'undefined') {
      new QRCode(canvas, { text: window.location.href, width: 120, height: 120, colorDark: '#e0e8ff', colorLight: 'transparent', correctLevel: QRCode.CorrectLevel.H });
    }
  } catch(e) {
    var ctx = canvas.getContext('2d');
    if (ctx) { ctx.fillStyle = '#e0e8ff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('QR', 60, 60); }
  }
}
// ---- Toast ----
function showToast(msg) {
  var existing = document.querySelector('.toast');
  if (existing) existing.remove();
  var toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = '<i class="fas fa-check-circle"></i> ' + msg;
  var tc = document.getElementById('toastContainer');
  if (tc) tc.appendChild(toast); else document.body.appendChild(toast);
  setTimeout(function() {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(function() { toast.remove(); }, 300);
  }, 2500);
}
// ---- Scroll Progress ----
function initScrollProgress() {
  var bar = document.getElementById('scrollProgress');
  if (!bar) return;
  function update() {
    var scrollTop = window.scrollY;
    var docHeight = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = (docHeight > 0 ? Math.min(scrollTop / docHeight * 100, 100) : 0) + '%';
  }
  window.addEventListener('scroll', update, { passive: true });
  update();
}
// ---- Mobile Preview ----
var _mobileActive = false;
function toggleMobilePreview() {
  _mobileActive = !_mobileActive;
  var body = document.body;
  var wrapper = document.getElementById('pageWrapper');
  var toggleText = document.getElementById('mobileToggleText');
  if (_mobileActive) {
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.id = 'pageWrapper';
      wrapper.className = 'page-wrapper';
      var children = Array.from(body.children);
      for (var i = 0; i < children.length; i++) {
        var child = children[i];
        var tag = child.tagName || '';
        var id = child.id || '';
        var cls = child.className || '';
        if (tag === 'SCRIPT' || id === 'toastContainer' || id === 'pageWrapper') continue;
        if (typeof cls === 'string' && (cls.indexOf('scroll-progress') >= 0 || cls.indexOf('cursor-glow') >= 0)) continue;
        wrapper.appendChild(child);
      }
      body.appendChild(wrapper);
    }
    body.classList.add('mobile-mode');
    if (toggleText) toggleText.textContent = '\u684c\u9762\u89c6\u56fe';
    showToast('\u5df2\u5207\u6362\u4e3a\u624b\u673a\u9884\u89c8');
  } else {
    if (wrapper) {
      var children = Array.from(wrapper.children);
      for (var i = 0; i < children.length; i++) {
        body.insertBefore(children[i], wrapper);
      }
      wrapper.remove();
    }
    body.classList.remove('mobile-mode');
    if (toggleText) toggleText.textContent = '\u624b\u673a\u9884\u89c8';
    showToast('\u5df2\u5207\u6362\u4e3a\u684c\u9762\u89c6\u56fe');
  }
}
// ---- Start ----
document.addEventListener('DOMContentLoaded', init);
