// ==================== GLOBAL APP STATE ====================
let state = {
  currentUser: null,
  courses: [],
  assignments: [],
  exams: [],
  notifications: [],
  notificationSettings: {
    d7: true,
    d3: true,
    d1: true,
    d0: true
  }
};

// Target date reference for this web application as requested (2026-06-20)
const TODAY_STR = "2026-06-20";

// Current Calendar View State
let currentCalYear = 2026;
let currentCalMonth = 5; // 0-indexed (June is 5)
let currentCalView = "month"; // month, week, day
let selectedCalDate = "2026-06-20"; // default selected date for Day view

// ==================== LOCAL STORAGE MANAGERS ====================
function loadState() {
  const sessionUser = localStorage.getItem("cf_session_user");
  if (sessionUser) {
    state.currentUser = JSON.parse(sessionUser);
    
    // Load lists belonging to this user
    const userId = state.currentUser.email;
    state.courses = JSON.parse(localStorage.getItem(`cf_courses_${userId}`)) || [];
    state.assignments = JSON.parse(localStorage.getItem(`cf_assignments_${userId}`)) || [];
    state.exams = JSON.parse(localStorage.getItem(`cf_exams_${userId}`)) || [];
    state.notifications = JSON.parse(localStorage.getItem(`cf_notifications_${userId}`)) || [];
    
    // Load Settings
    const userSettings = localStorage.getItem(`cf_settings_${userId}`);
    if (userSettings) {
      state.notificationSettings = JSON.parse(userSettings);
    } else {
      state.notificationSettings = { d7: true, d3: true, d1: true, d0: true };
    }
  } else {
    state.currentUser = null;
  }
}

function saveState() {
  if (state.currentUser) {
    const userId = state.currentUser.email;
    localStorage.setItem(`cf_courses_${userId}`, JSON.stringify(state.courses));
    localStorage.setItem(`cf_assignments_${userId}`, JSON.stringify(state.assignments));
    localStorage.setItem(`cf_exams_${userId}`, JSON.stringify(state.exams));
    localStorage.setItem(`cf_notifications_${userId}`, JSON.stringify(state.notifications));
    localStorage.setItem(`cf_settings_${userId}`, JSON.stringify(state.notificationSettings));
    localStorage.setItem("cf_session_user", JSON.stringify(state.currentUser));
  } else {
    localStorage.removeItem("cf_session_user");
  }
}

// ==================== DATE HELPER FUNCTIONS ====================
function getDaysDiff(dateStr1, dateStr2) {
  const d1 = new Date(dateStr1);
  const d2 = new Date(dateStr2);
  d1.setHours(0, 0, 0, 0);
  d2.setHours(0, 0, 0, 0);
  const diffTime = d2.getTime() - d1.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

function formatKoreanDate(dateStr) {
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  const d = new Date(dateStr);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const date = d.getDate();
  const day = days[d.getDay()];
  return `${year}년 ${month}월 ${date}일 ${day}요일`;
}

function getDDayString(dueDateStr) {
  const diff = getDaysDiff(TODAY_STR, dueDateStr);
  if (diff === 0) return "D-Day";
  if (diff > 0) return `D-${diff}`;
  return `만료 (D+${Math.abs(diff)})`;
}

// ==================== INITIALIZATION & ROUTING ====================
document.addEventListener("DOMContentLoaded", () => {
  loadState();
  initAppRouting();
  initAuthHandlers();
  initCRUDHandlers();
  initNotiCenter();
  initCalendarControls();
  
  if (state.currentUser) {
    enterAppMode();
  } else {
    enterAuthMode();
  }
});

function enterAuthMode() {
  document.body.className = "auth-mode";
  document.getElementById("login-form").reset();
  document.getElementById("signup-form").reset();
}

function enterAppMode() {
  document.body.className = "app-mode";
  
  // Set UI elements with user data
  document.getElementById("sidebar-username").innerText = state.currentUser.name;
  document.getElementById("header-username-display").innerText = `${state.currentUser.name} 님`;
  
  // Avatar initials
  const initials = state.currentUser.name.substring(0, 2).toUpperCase();
  document.getElementById("sidebar-avatar").innerText = initials;
  
  // Trigger system engines
  checkAndGenerateNotifications();
  
  // Navigate to Dashboard by default
  navigateToView("dashboard");
}

function initAppRouting() {
  const menuItems = document.querySelectorAll(".menu-item");
  menuItems.forEach(item => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const target = item.getAttribute("data-target");
      navigateToView(target);
      
      // Close sidebar in mobile view after choosing a menu
      document.querySelector(".sidebar").classList.remove("mobile-active");
    });
  });
  
  // Sidebar Toggle for Mobile
  const toggleBtn = document.getElementById("sidebar-toggle-btn");
  toggleBtn.addEventListener("click", () => {
    document.querySelector(".sidebar").classList.toggle("mobile-active");
  });
}

function navigateToView(targetViewId) {
  // Update active state in sidebar
  document.querySelectorAll(".sidebar-menu .menu-item").forEach(item => {
    if (item.getAttribute("data-target") === targetViewId) {
      item.classList.add("active");
    } else {
      item.classList.remove("active");
    }
  });

  // Switch active section in content body
  document.querySelectorAll(".view-section").forEach(sec => {
    if (sec.id === `${targetViewId}-section`) {
      sec.classList.add("active");
    } else {
      sec.classList.remove("active");
    }
  });

  // Reload view specific data
  if (targetViewId === "dashboard") {
    renderDashboard();
  } else if (targetViewId === "calendar") {
    renderCalendar();
  } else if (targetViewId === "courses") {
    renderCourses();
  } else if (targetViewId === "assignments") {
    renderAssignments();
  } else if (targetViewId === "exams") {
    renderExams();
  } else if (targetViewId === "settings") {
    loadSettingsView();
  }
}

// ==================== AUTH MODULE (LOGIN & SIGNUP) ====================
function initAuthHandlers() {
  const goSignup = document.getElementById("go-signup");
  const goLogin = document.getElementById("go-login");
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const logoutBtn = document.getElementById("logout-btn");

  goSignup.addEventListener("click", (e) => {
    e.preventDefault();
    loginForm.classList.remove("active");
    signupForm.classList.add("active");
  });

  goLogin.addEventListener("click", (e) => {
    e.preventDefault();
    signupForm.classList.remove("active");
    loginForm.classList.add("active");
  });

  // Login handler
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    const users = JSON.parse(localStorage.getItem("cf_users")) || [];
    const foundUser = users.find(u => u.email === email && u.password === password);

    if (foundUser) {
      state.currentUser = foundUser;
      saveState();
      loadState(); // load lists associated with the user
      enterAppMode();
    } else {
      alert("이메일 주소 또는 비밀번호가 올바르지 않습니다.");
    }
  });

  // Signup handler
  signupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const password = document.getElementById("signup-password").value;

    const users = JSON.parse(localStorage.getItem("cf_users")) || [];
    if (users.some(u => u.email === email)) {
      alert("이미 동일한 이메일로 가입된 계정이 존재합니다.");
      return;
    }

    const newUser = { name, email, password };
    users.push(newUser);
    localStorage.setItem("cf_users", JSON.stringify(users));

    alert("회원가입이 완료되었습니다! 로그인해 주세요.");
    signupForm.classList.remove("active");
    loginForm.classList.add("active");
  });

  // Logout handler
  logoutBtn.addEventListener("click", () => {
    if (confirm("로그아웃 하시겠습니까?")) {
      state.currentUser = null;
      saveState();
      enterAuthMode();
    }
  });
}

// ==================== NOTIFICATION SYSTEM ====================
function initNotiCenter() {
  const bell = document.getElementById("noti-bell-trigger");
  const panel = document.getElementById("noti-dropdown-panel");
  const markAllRead = document.getElementById("mark-all-read-btn");
  
  bell.addEventListener("click", (e) => {
    e.stopPropagation();
    panel.classList.toggle("active");
  });
  
  document.addEventListener("click", () => {
    panel.classList.remove("active");
  });
  
  panel.addEventListener("click", (e) => {
    e.stopPropagation();
  });
  
  markAllRead.addEventListener("click", () => {
    state.notifications.forEach(n => n.isRead = true);
    saveState();
    updateNotiBadge();
    renderNotifications();
  });
}

// Run checks on user schedules to generate notifications dynamically
function checkAndGenerateNotifications() {
  if (!state.currentUser) return;
  
  let newNotificationsCount = 0;
  
  // Check Assignments
  state.assignments.forEach(assign => {
    if (assign.status === "completed") return; // skip completed assignments
    
    const diff = getDaysDiff(TODAY_STR, assign.due);
    if (diff < 0) return; // skip expired ones
    
    const course = state.courses.find(c => c.id === assign.courseId);
    const courseName = course ? course.name : "과목 없음";
    
    // Check D-7, D-3, D-1, D-0 Warning based on Settings
    const timings = [
      { day: 7, enabled: state.notificationSettings.d7, key: "d7", text: "마감 7일 전입니다. 과제 분량과 자료를 미리 점검해 보세요!" },
      { day: 3, enabled: state.notificationSettings.d3, key: "d3", text: "마감 3일 전입니다. 본격적으로 완성도를 높일 시간입니다." },
      { day: 1, enabled: state.notificationSettings.d1, key: "d1", text: "마감 하루 전(1일 전)입니다! 최종 점검 후 누락 없이 제출하세요." },
      { day: 0, enabled: state.notificationSettings.d0, key: "d0", text: "오늘 마감되는 날입니다! 지금 제출 상태를 반드시 확인하세요." }
    ];
    
    timings.forEach(t => {
      if (diff === t.day && t.enabled) {
        const notiKey = `noti_assign_${assign.id}_d${t.day}`;
        // Check if this specific warning notification already exists
        const exists = state.notifications.some(n => n.id === notiKey);
        if (!exists) {
          state.notifications.unshift({
            id: notiKey,
            title: `[과제 마감 임박] ${courseName} - ${assign.name}`,
            desc: t.text,
            time: TODAY_STR,
            isRead: false,
            targetView: "assignments"
          });
          newNotificationsCount++;
        }
      }
    });
  });

  // Check Exams
  state.exams.forEach(exam => {
    const diff = getDaysDiff(TODAY_STR, exam.date);
    if (diff < 0) return; // skip past exams
    
    const course = state.courses.find(c => c.id === exam.courseId);
    const courseName = course ? course.name : "과목 없음";
    
    const timings = [
      { day: 7, enabled: state.notificationSettings.d7, key: "d7", text: "시험 7일 전입니다. 시험 범위 복습 및 스터디 플랜을 확인하세요." },
      { day: 3, enabled: state.notificationSettings.d3, key: "d3", text: "시험 3일 전입니다. 기출 풀이와 핵심 요약 노트를 꼼꼼히 공부하세요." },
      { day: 1, enabled: state.notificationSettings.d1, key: "d1", text: "시험 하루 전(1일 전)입니다! 컨디션 관리 및 준비물을 미리 체크하세요." },
      { day: 0, enabled: state.notificationSettings.d0, key: "d0", text: `오늘 시험일입니다! (시간: ${exam.time}) 힘내세요, 좋은 결과 있길 바랍니다! 💯` }
    ];
    
    timings.forEach(t => {
      if (diff === t.day && t.enabled) {
        const notiKey = `noti_exam_${exam.id}_d${t.day}`;
        const exists = state.notifications.some(n => n.id === notiKey);
        if (!exists) {
          state.notifications.unshift({
            id: notiKey,
            title: `[시험 일정 리마인드] ${courseName} - ${exam.name}`,
            desc: t.text,
            time: TODAY_STR,
            isRead: false,
            targetView: "exams"
          });
          newNotificationsCount++;
        }
      }
    });
  });

  if (newNotificationsCount > 0) {
    saveState();
  }
  
  updateNotiBadge();
  renderNotifications();
}

function updateNotiBadge() {
  const unreadCount = state.notifications.filter(n => !n.isRead).length;
  const badge = document.getElementById("noti-badge-count");
  badge.innerText = unreadCount;
  badge.setAttribute("data-count", unreadCount);
}

function renderNotifications() {
  const container = document.getElementById("noti-list-container");
  container.innerHTML = "";
  
  if (state.notifications.length === 0) {
    container.innerHTML = '<div class="noti-empty">새로운 알림이 없습니다.</div>';
    return;
  }
  
  state.notifications.forEach(noti => {
    const item = document.createElement("div");
    item.className = `noti-item ${noti.isRead ? '' : 'unread'}`;
    item.innerHTML = `
      <span class="noti-item-title">${escapeHtml(noti.title)}</span>
      <span class="noti-item-desc">${escapeHtml(noti.desc)}</span>
      <span class="noti-item-time">${noti.time}</span>
    `;
    
    item.addEventListener("click", () => {
      noti.isRead = true;
      saveState();
      updateNotiBadge();
      renderNotifications();
      
      // Navigate to respective view
      if (noti.targetView) {
        navigateToView(noti.targetView);
        document.getElementById("noti-dropdown-panel").classList.remove("active");
      }
    });
    
    container.appendChild(item);
  });
}

function loadSettingsView() {
  document.getElementById("setting-d7").checked = state.notificationSettings.d7;
  document.getElementById("setting-d3").checked = state.notificationSettings.d3;
  document.getElementById("setting-d1").checked = state.notificationSettings.d1;
  document.getElementById("setting-d0").checked = state.notificationSettings.d0;
}

// Bind Settings Save
document.getElementById("save-settings-btn").addEventListener("click", () => {
  state.notificationSettings.d7 = document.getElementById("setting-d7").checked;
  state.notificationSettings.d3 = document.getElementById("setting-d3").checked;
  state.notificationSettings.d1 = document.getElementById("setting-d1").checked;
  state.notificationSettings.d0 = document.getElementById("setting-d0").checked;
  
  saveState();
  alert("알림 설정이 정상적으로 저장되었습니다.");
  checkAndGenerateNotifications(); // re-eval with new toggles
});

// ==================== DASHBOARD DISPLAY ====================
function renderDashboard() {
  document.getElementById("dash-welcome-name").innerText = state.currentUser.name;
  document.getElementById("dash-date-today").innerText = formatKoreanDate(TODAY_STR);
  
  const total = state.assignments.length;
  const completed = state.assignments.filter(a => a.status === "completed").length;
  
  // Upcoming schedules (uncompleted assignments + exams in the future)
  const pendingAssignments = state.assignments.filter(a => a.status !== "completed");
  const pendingExams = state.exams.filter(e => getDaysDiff(TODAY_STR, e.date) >= 0);
  const pendingCount = pendingAssignments.length + pendingExams.length;
  
  document.getElementById("dash-total-assignments").innerText = total;
  document.getElementById("dash-completed-assignments").innerText = completed;
  document.getElementById("dash-pending-schedules").innerText = pendingCount;
  
  // Calculate Progress Percent
  const progressPercent = total === 0 ? 0 : Math.round((completed / total) * 100);
  document.getElementById("dash-progress-percent").innerText = `${progressPercent}%`;
  
  // Update SVG Ring
  const circle = document.getElementById("dash-progress-ring");
  const radius = circle.r.baseVal.value;
  const circumference = radius * 2 * Math.PI;
  circle.style.strokeDasharray = `${circumference} ${circumference}`;
  
  const offset = circumference - (progressPercent / 100) * circumference;
  circle.style.strokeDashoffset = offset;
  
  // Load urgent schedules list (D-7 or less and D-Day)
  const urgentContainer = document.getElementById("dash-urgent-list");
  urgentContainer.innerHTML = "";
  
  const urgentList = [];
  
  // Filter uncompleted assignments with due <= 7 days away
  state.assignments.forEach(assign => {
    if (assign.status === "completed") return;
    const diff = getDaysDiff(TODAY_STR, assign.due);
    if (diff >= 0 && diff <= 7) {
      urgentList.push({
        type: "assignment",
        id: assign.id,
        name: assign.name,
        date: assign.due,
        diff: diff,
        courseId: assign.courseId,
        priority: assign.priority
      });
    }
  });

  // Filter exams <= 7 days away
  state.exams.forEach(exam => {
    const diff = getDaysDiff(TODAY_STR, exam.date);
    if (diff >= 0 && diff <= 7) {
      urgentList.push({
        type: "exam",
        id: exam.id,
        name: exam.name,
        date: exam.date,
        diff: diff,
        courseId: exam.courseId,
        time: exam.time,
        priority: "exam"
      });
    }
  });
  
  // Sort by days left
  urgentList.sort((a, b) => a.diff - b.diff);
  
  if (urgentList.length === 0) {
    urgentContainer.innerHTML = `
      <div class="list-empty">
        <i class="fa-regular fa-calendar-check"></i>
        <p>현재 마감 임박한 일정이 없습니다. 여유로운 상태입니다! 🎉</p>
      </div>
    `;
    return;
  }
  
  urgentList.forEach(item => {
    const course = state.courses.find(c => c.id === item.courseId);
    const courseName = course ? course.name : "과목 정보 없음";
    
    const div = document.createElement("div");
    div.className = "urgent-item";
    
    let priorityBadge = "";
    if (item.type === "assignment") {
      priorityBadge = `<span class="badge badge-priority ${item.priority}">${item.priority === 'high' ? '높음' : item.priority === 'normal' ? '보통' : '낮음'}</span>`;
    } else {
      priorityBadge = `<span class="badge badge-course" style="color:var(--color-info); border-color:rgba(59,130,246,0.3)">시험</span>`;
    }
    
    div.innerHTML = `
      <div class="urgent-info-left">
        <span class="urgent-title">${escapeHtml(item.name)}</span>
        <div class="urgent-meta">
          <span>${escapeHtml(courseName)}</span>
          <span>|</span>
          <span>${item.type === 'assignment' ? '과제' : '시험'}</span>
          <span>|</span>
          <span>${item.date} ${item.time ? item.time : ''}</span>
          ${priorityBadge}
        </div>
      </div>
      <div class="urgent-dday">D-${item.diff === 0 ? 'Day' : item.diff}</div>
    `;
    
    // Clicking takes user to the details
    div.addEventListener("click", () => {
      showDetailModal(item.type, item.id);
    });
    
    urgentContainer.appendChild(div);
  });
}

// ==================== COURSE CRUD MODULE ====================
function renderCourses() {
  const container = document.getElementById("courses-list-container");
  container.innerHTML = "";
  
  if (state.courses.length === 0) {
    container.innerHTML = `
      <div class="grid-empty list-empty">
        <i class="fa-solid fa-folder-open"></i>
        <p>등록된 과목이 없습니다. 새로운 과목을 수강등록 해보세요!</p>
      </div>
    `;
    return;
  }
  
  state.courses.forEach(course => {
    const card = document.createElement("div");
    card.className = "course-card glass-panel";
    card.innerHTML = `
      <div class="course-info">
        <h3>${escapeHtml(course.name)}</h3>
        <p><i class="fa-solid fa-user-tie"></i> 담당: ${escapeHtml(course.professor)}</p>
      </div>
      <div class="course-card-actions">
        <button class="btn btn-secondary btn-icon edit-course-btn" data-id="${course.id}"><i class="fa-solid fa-pen"></i></button>
        <button class="btn btn-danger btn-icon delete-course-btn" data-id="${course.id}"><i class="fa-solid fa-trash"></i></button>
      </div>
    `;
    
    // Bind Edit Button
    card.querySelector(".edit-course-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openCourseModal(course.id);
    });
    
    // Bind Delete Button
    card.querySelector(".delete-course-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      deleteCourse(course.id);
    });
    
    container.appendChild(card);
  });
}

function openCourseModal(courseId = null) {
  const modal = document.getElementById("course-modal");
  const title = document.getElementById("course-modal-title");
  const form = document.getElementById("course-form");
  
  form.reset();
  
  if (courseId) {
    title.innerText = "수강 과목 수정";
    const course = state.courses.find(c => c.id === courseId);
    if (course) {
      document.getElementById("course-id-field").value = course.id;
      document.getElementById("course-name").value = course.name;
      document.getElementById("course-professor").value = course.professor;
    }
  } else {
    title.innerText = "새 수강 과목 등록";
    document.getElementById("course-id-field").value = "";
  }
  
  modal.classList.add("active");
}

function deleteCourse(courseId) {
  // Warn about cascade delete
  const assignmentsCount = state.assignments.filter(a => a.courseId === courseId).length;
  const examsCount = state.exams.filter(e => e.courseId === courseId).length;
  
  let warningMessage = "이 과목을 수강 목록에서 삭제하시겠습니까?";
  if (assignmentsCount > 0 || examsCount > 0) {
    warningMessage += `\n*주의: 해당 과목과 연동된 과제 ${assignmentsCount}개 및 시험 일정 ${examsCount}개도 함께 삭제됩니다!`;
  }
  
  if (confirm(warningMessage)) {
    // Delete associated assignments & exams
    state.assignments = state.assignments.filter(a => a.courseId !== courseId);
    state.exams = state.exams.filter(e => e.courseId !== courseId);
    
    // Delete course
    state.courses = state.courses.filter(c => c.id !== courseId);
    
    saveState();
    renderCourses();
    checkAndGenerateNotifications();
  }
}

// ==================== ASSIGNMENT CRUD MODULE ====================
function renderAssignments() {
  const container = document.getElementById("assignments-list-container");
  container.innerHTML = "";
  
  // Fetch filter states
  const courseFilter = document.getElementById("assign-filter-course").value;
  const statusFilter = document.getElementById("assign-filter-status").value;
  const priorityFilter = document.getElementById("assign-filter-priority").value;
  const sortBy = document.getElementById("assign-sort-by").value;
  
  // Populate filter courses list
  populateCourseDropdowns();
  
  let filtered = [...state.assignments];
  
  // Apply Course Filter
  if (courseFilter !== "all") {
    filtered = filtered.filter(a => a.courseId === courseFilter);
  }
  
  // Apply Status Filter
  if (statusFilter !== "all") {
    filtered = filtered.filter(a => a.status === statusFilter);
  }
  
  // Apply Priority Filter
  if (priorityFilter !== "all") {
    filtered = filtered.filter(a => a.priority === priorityFilter);
  }
  
  // Apply Sort
  if (sortBy === "due-asc") {
    filtered.sort((a, b) => new Date(a.due) - new Date(b.due));
  } else if (sortBy === "due-desc") {
    filtered.sort((a, b) => new Date(b.due) - new Date(a.due));
  }
  
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="list-empty">
        <i class="fa-solid fa-clipboard-list"></i>
        <p>조건에 부합하는 등록된 과제 일정이 없습니다.</p>
      </div>
    `;
    return;
  }
  
  filtered.forEach(assign => {
    const course = state.courses.find(c => c.id === assign.courseId);
    const courseName = course ? course.name : "과목 없음";
    
    const card = document.createElement("div");
    card.className = `schedule-card glass-panel ${assign.status === 'completed' ? 'completed' : ''}`;
    
    const daysDiff = getDaysDiff(TODAY_STR, assign.due);
    const dDayStr = getDDayString(assign.due);
    
    let dDayBadgeClass = "text-warning";
    if (daysDiff === 0 || daysDiff === 1) dDayBadgeClass = "text-danger";
    else if (daysDiff < 0) dDayBadgeClass = "text-muted";
    
    let statusText = "시작 전";
    if (assign.status === "in-progress") statusText = "진행 중";
    else if (assign.status === "completed") statusText = "완료";
    
    let priorityText = "보통";
    if (assign.priority === "high") priorityText = "높음";
    else if (assign.priority === "low") priorityText = "낮음";
    
    card.innerHTML = `
      <div class="schedule-card-left">
        <div class="check-wrapper">
          <input type="checkbox" class="assign-complete-checkbox" ${assign.status === 'completed' ? 'checked' : ''} data-id="${assign.id}">
        </div>
        
        <div class="schedule-card-info">
          <div class="schedule-title-row">
            <span class="schedule-title">${escapeHtml(assign.name)}</span>
            <span class="badge badge-course">${escapeHtml(courseName)}</span>
            <span class="badge badge-priority ${assign.priority}">${priorityText}</span>
            <span class="badge badge-status ${assign.status}">${statusText}</span>
          </div>
          ${assign.desc ? `<p class="schedule-desc">${escapeHtml(assign.desc)}</p>` : ''}
        </div>
      </div>
      
      <div class="schedule-card-right">
        <div class="schedule-date-meta">
          <span class="schedule-due-label">마감: ${assign.due}</span>
          <span class="schedule-due-dday ${dDayBadgeClass}">${dDayStr}</span>
        </div>
        <div class="schedule-card-actions">
          <button class="btn btn-secondary btn-icon edit-assign-btn" data-id="${assign.id}"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-danger btn-icon delete-assign-btn" data-id="${assign.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `;
    
    // Checkbox toggle
    card.querySelector(".assign-complete-checkbox").addEventListener("click", (e) => {
      e.stopPropagation();
      toggleAssignmentCompletion(assign.id);
    });
    
    // Edit action
    card.querySelector(".edit-assign-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openAssignmentModal(assign.id);
    });
    
    // Delete action
    card.querySelector(".delete-assign-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      deleteAssignment(assign.id);
    });
    
    // Clicking the card body shows details
    card.addEventListener("click", (e) => {
      if (!e.target.closest("button") && !e.target.closest("input")) {
        showDetailModal("assignment", assign.id);
      }
    });
    
    container.appendChild(card);
  });
}

function toggleAssignmentCompletion(assignId) {
  const assign = state.assignments.find(a => a.id === assignId);
  if (assign) {
    assign.status = assign.status === "completed" ? "in-progress" : "completed";
    saveState();
    renderAssignments();
    checkAndGenerateNotifications(); // Re-evaluate warnings
  }
}

function openAssignmentModal(assignId = null) {
  // Ensure courses exist first
  if (state.courses.length === 0) {
    alert("과제를 등록하려면 먼저 수강 과목을 하나 이상 등록하셔야 합니다.");
    navigateToView("courses");
    return;
  }
  
  const modal = document.getElementById("assignment-modal");
  const title = document.getElementById("assignment-modal-title");
  const form = document.getElementById("assignment-form");
  
  form.reset();
  populateCourseDropdowns();
  
  if (assignId) {
    title.innerText = "과제 일정 정보 수정";
    const assign = state.assignments.find(a => a.id === assignId);
    if (assign) {
      document.getElementById("assignment-id-field").value = assign.id;
      document.getElementById("assignment-course").value = assign.courseId;
      document.getElementById("assignment-name").value = assign.name;
      document.getElementById("assignment-desc").value = assign.desc;
      document.getElementById("assignment-due").value = assign.due;
      document.getElementById("assignment-priority").value = assign.priority;
      document.getElementById("assignment-status").value = assign.status;
    }
  } else {
    title.innerText = "새 과제 일정 등록";
    document.getElementById("assignment-id-field").value = "";
  }
  
  modal.classList.add("active");
}

function deleteAssignment(assignId) {
  if (confirm("이 과제 일정을 영구 삭제하시겠습니까?")) {
    state.assignments = state.assignments.filter(a => a.id !== assignId);
    saveState();
    renderAssignments();
    checkAndGenerateNotifications();
  }
}

// ==================== EXAM CRUD MODULE ====================
function renderExams() {
  const container = document.getElementById("exams-list-container");
  container.innerHTML = "";
  
  // Sort exams by date-time ascending
  const sortedExams = [...state.exams].sort((a, b) => {
    const dateTimeA = new Date(`${a.date}T${a.time}`);
    const dateTimeB = new Date(`${b.date}T${b.time}`);
    return dateTimeA - dateTimeB;
  });
  
  if (sortedExams.length === 0) {
    container.innerHTML = `
      <div class="list-empty">
        <i class="fa-solid fa-pen-nib"></i>
        <p>등록된 시험 일정이 없습니다. 일정을 추가하여 체계적으로 예습하세요!</p>
      </div>
    `;
    return;
  }
  
  sortedExams.forEach(exam => {
    const course = state.courses.find(c => c.id === exam.courseId);
    const courseName = course ? course.name : "과목 없음";
    
    const card = document.createElement("div");
    card.className = "schedule-card glass-panel";
    
    const daysDiff = getDaysDiff(TODAY_STR, exam.date);
    const dDayStr = getDDayString(exam.date);
    
    let dDayBadgeClass = "text-warning";
    if (daysDiff === 0 || daysDiff === 1) dDayBadgeClass = "text-danger";
    else if (daysDiff < 0) dDayBadgeClass = "text-muted";
    
    card.innerHTML = `
      <div class="schedule-card-left">
        <div class="schedule-card-info">
          <div class="schedule-title-row">
            <span class="schedule-title">${escapeHtml(exam.name)}</span>
            <span class="badge badge-course">${escapeHtml(courseName)}</span>
            <span class="badge badge-course" style="color:var(--color-info); border-color:rgba(59,130,246,0.3)">시험</span>
          </div>
          <p class="schedule-desc"><i class="fa-regular fa-clock"></i> 시험 시간: ${exam.time}</p>
        </div>
      </div>
      
      <div class="schedule-card-right">
        <div class="schedule-date-meta">
          <span class="schedule-due-label">시험일: ${exam.date}</span>
          <span class="schedule-due-dday ${dDayBadgeClass}">${dDayStr}</span>
        </div>
        <div class="schedule-card-actions">
          <button class="btn btn-secondary btn-icon edit-exam-btn" data-id="${exam.id}"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-danger btn-icon delete-exam-btn" data-id="${exam.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    `;
    
    // Edit handler
    card.querySelector(".edit-exam-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openExamModal(exam.id);
    });
    
    // Delete handler
    card.querySelector(".delete-exam-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      deleteExam(exam.id);
    });
    
    // Click card details
    card.addEventListener("click", (e) => {
      if (!e.target.closest("button")) {
        showDetailModal("exam", exam.id);
      }
    });
    
    container.appendChild(card);
  });
}

function openExamModal(examId = null) {
  // Ensure courses exist first
  if (state.courses.length === 0) {
    alert("시험 일정을 등록하려면 먼저 수강 과목을 하나 이상 등록하셔야 합니다.");
    navigateToView("courses");
    return;
  }
  
  const modal = document.getElementById("exam-modal");
  const title = document.getElementById("exam-modal-title");
  const form = document.getElementById("exam-form");
  
  form.reset();
  populateCourseDropdowns();
  
  if (examId) {
    title.innerText = "시험 일정 정보 수정";
    const exam = state.exams.find(e => e.id === examId);
    if (exam) {
      document.getElementById("exam-id-field").value = exam.id;
      document.getElementById("exam-course").value = exam.courseId;
      document.getElementById("exam-name").value = exam.name;
      document.getElementById("exam-date").value = exam.date;
      document.getElementById("exam-time").value = exam.time;
    }
  } else {
    title.innerText = "새 시험 일정 등록";
    document.getElementById("exam-id-field").value = "";
  }
  
  modal.classList.add("active");
}

function deleteExam(examId) {
  if (confirm("이 시험 일정을 영구 삭제하시겠습니까?")) {
    state.exams = state.exams.filter(e => e.id !== examId);
    saveState();
    renderExams();
    checkAndGenerateNotifications();
  }
}

// Helper to fill Course Select fields dynamically
function populateCourseDropdowns() {
  const assignFilter = document.getElementById("assign-filter-course");
  const assignSelect = document.getElementById("assignment-course");
  const examSelect = document.getElementById("exam-course");
  
  const savedFilterVal = assignFilter.value;
  
  // Clear
  assignFilter.innerHTML = '<option value="all">전체 과목</option>';
  assignSelect.innerHTML = '<option value="" disabled selected>과목을 선택하세요</option>';
  examSelect.innerHTML = '<option value="" disabled selected>과목을 선택하세요</option>';
  
  state.courses.forEach(course => {
    assignFilter.innerHTML += `<option value="${course.id}">${escapeHtml(course.name)}</option>`;
    assignSelect.innerHTML += `<option value="${course.id}">${escapeHtml(course.name)}</option>`;
    examSelect.innerHTML += `<option value="${course.id}">${escapeHtml(course.name)}</option>`;
  });
  
  assignFilter.value = savedFilterVal;
}

// ==================== BIND SUBMIT EVENTS FOR ALL MODAL FORMS ====================
function initCRUDHandlers() {
  // Modal close buttons
  document.querySelectorAll(".close-modal-btn, [data-modal]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const modalId = btn.getAttribute("data-modal");
      if (modalId) {
        document.getElementById(modalId).classList.remove("active");
      }
    });
  });

  // Course Form Submit
  document.getElementById("course-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("course-id-field").value;
    const name = document.getElementById("course-name").value.trim();
    const professor = document.getElementById("course-professor").value.trim();
    
    if (id) {
      // Edit
      const index = state.courses.findIndex(c => c.id === id);
      if (index > -1) {
        state.courses[index].name = name;
        state.courses[index].professor = professor;
      }
    } else {
      // Add
      const newCourse = {
        id: Date.now().toString(),
        name,
        professor
      };
      state.courses.push(newCourse);
    }
    
    saveState();
    document.getElementById("course-modal").classList.remove("active");
    renderCourses();
    checkAndGenerateNotifications(); // trigger alarm recalculation
  });

  // Assignment Form Submit
  document.getElementById("assignment-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("assignment-id-field").value;
    const courseId = document.getElementById("assignment-course").value;
    const name = document.getElementById("assignment-name").value.trim();
    const desc = document.getElementById("assignment-desc").value.trim();
    const due = document.getElementById("assignment-due").value;
    const priority = document.getElementById("assignment-priority").value;
    const status = document.getElementById("assignment-status").value;

    if (id) {
      // Edit
      const index = state.assignments.findIndex(a => a.id === id);
      if (index > -1) {
        state.assignments[index].courseId = courseId;
        state.assignments[index].name = name;
        state.assignments[index].desc = desc;
        state.assignments[index].due = due;
        state.assignments[index].priority = priority;
        state.assignments[index].status = status;
      }
    } else {
      // Add
      const newAssign = {
        id: Date.now().toString(),
        courseId,
        name,
        desc,
        due,
        priority,
        status
      };
      state.assignments.push(newAssign);
    }

    saveState();
    document.getElementById("assignment-modal").classList.remove("active");
    renderAssignments();
    checkAndGenerateNotifications();
  });

  // Exam Form Submit
  document.getElementById("exam-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("exam-id-field").value;
    const courseId = document.getElementById("exam-course").value;
    const name = document.getElementById("exam-name").value.trim();
    const date = document.getElementById("exam-date").value;
    const time = document.getElementById("exam-time").value;

    if (id) {
      // Edit
      const index = state.exams.findIndex(e => e.id === id);
      if (index > -1) {
        state.exams[index].courseId = courseId;
        state.exams[index].name = name;
        state.exams[index].date = date;
        state.exams[index].time = time;
      }
    } else {
      // Add
      const newExam = {
        id: Date.now().toString(),
        courseId,
        name,
        date,
        time
      };
      state.exams.push(newExam);
    }

    saveState();
    document.getElementById("exam-modal").classList.remove("active");
    renderExams();
    checkAndGenerateNotifications();
  });

  // Open modals handlers
  document.getElementById("open-add-course-modal-btn").addEventListener("click", () => openCourseModal());
  document.getElementById("open-add-assignment-modal-btn").addEventListener("click", () => openAssignmentModal());
  document.getElementById("open-add-exam-modal-btn").addEventListener("click", () => openExamModal());

  // Bind change events to Assignment filter controls for immediate update
  document.getElementById("assign-filter-course").addEventListener("change", renderAssignments);
  document.getElementById("assign-filter-status").addEventListener("change", renderAssignments);
  document.getElementById("assign-filter-priority").addEventListener("change", renderAssignments);
  document.getElementById("assign-sort-by").addEventListener("change", renderAssignments);
}

// ==================== DETAIL POPUP MODAL ====================
function showDetailModal(type, id) {
  const modal = document.getElementById("detail-modal");
  const typeBadge = document.getElementById("detail-item-type-badge");
  const title = document.getElementById("detail-item-title");
  const courseVal = document.getElementById("detail-item-course");
  const datetimeVal = document.getElementById("detail-item-datetime");
  const priorityVal = document.getElementById("detail-item-priority");
  const statusVal = document.getElementById("detail-item-status");
  const descVal = document.getElementById("detail-item-desc");
  
  const priorityWrapper = document.getElementById("detail-priority-wrapper");
  const statusWrapper = document.getElementById("detail-status-wrapper");
  
  const editBtn = document.getElementById("detail-edit-btn");
  const deleteBtn = document.getElementById("detail-delete-btn");

  // Rebind clean buttons
  const newEditBtn = editBtn.cloneNode(true);
  const newDeleteBtn = deleteBtn.cloneNode(true);
  editBtn.parentNode.replaceChild(newEditBtn, editBtn);
  deleteBtn.parentNode.replaceChild(newDeleteBtn, deleteBtn);

  if (type === "assignment") {
    const item = state.assignments.find(a => a.id === id);
    if (!item) return;
    
    const course = state.courses.find(c => c.id === item.courseId);
    
    typeBadge.innerText = "과제 일정";
    typeBadge.style.background = "var(--gradient-brand)";
    
    title.innerText = item.name;
    courseVal.innerText = course ? course.name : "없음";
    datetimeVal.innerText = `${item.due} 마감`;
    
    priorityWrapper.style.display = "flex";
    statusWrapper.style.display = "flex";
    
    priorityVal.innerText = item.priority === 'high' ? '높음' : item.priority === 'normal' ? '보통' : '낮음';
    statusVal.innerText = item.status === 'completed' ? '완료' : item.status === 'in-progress' ? '진행 중' : '시작 전';
    descVal.innerText = item.desc || "상세 설명이 등록되어 있지 않습니다.";
    
    newEditBtn.addEventListener("click", () => {
      modal.classList.remove("active");
      openAssignmentModal(id);
    });
    
    newDeleteBtn.addEventListener("click", () => {
      if (confirm("이 과제 일정을 삭제하시겠습니까?")) {
        state.assignments = state.assignments.filter(a => a.id !== id);
        saveState();
        modal.classList.remove("active");
        navigateToView("assignments");
        checkAndGenerateNotifications();
      }
    });
    
  } else if (type === "exam") {
    const item = state.exams.find(e => e.id === id);
    if (!item) return;
    
    const course = state.courses.find(c => c.id === item.courseId);
    
    typeBadge.innerText = "시험 일정";
    typeBadge.style.background = "var(--color-info)";
    
    title.innerText = item.name;
    courseVal.innerText = course ? course.name : "없음";
    datetimeVal.innerText = `${item.date} (${item.time})`;
    
    priorityWrapper.style.display = "none";
    statusWrapper.style.display = "none";
    
    descVal.innerText = `담당 교수: ${course ? course.professor : '없음'}\n시험 일자 및 시간에 늦지 않도록 준비하세요.`;
    
    newEditBtn.addEventListener("click", () => {
      modal.classList.remove("active");
      openExamModal(id);
    });
    
    newDeleteBtn.addEventListener("click", () => {
      if (confirm("이 시험 일정을 삭제하시겠습니까?")) {
        state.exams = state.exams.filter(e => e.id !== id);
        saveState();
        modal.classList.remove("active");
        navigateToView("exams");
        checkAndGenerateNotifications();
      }
    });
  }
  
  modal.classList.add("active");
}

// ==================== PREMIUM CALENDAR ENGINE ====================
function initCalendarControls() {
  // Monthly, Weekly, Daily switches
  document.querySelectorAll(".calendar-view-toggles .btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".calendar-view-toggles .btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentCalView = btn.getAttribute("data-view");
      renderCalendar();
    });
  });

  // Prev / Next Monthly Nav
  document.getElementById("cal-prev-btn").addEventListener("click", () => {
    adjustCalendarDate(-1);
  });
  
  document.getElementById("cal-next-btn").addEventListener("click", () => {
    adjustCalendarDate(1);
  });

  // Today navigation
  document.getElementById("cal-today-btn").addEventListener("click", () => {
    const today = new Date(TODAY_STR);
    currentCalYear = today.getFullYear();
    currentCalMonth = today.getMonth();
    selectedCalDate = TODAY_STR;
    renderCalendar();
  });
}

function adjustCalendarDate(offset) {
  if (currentCalView === "month") {
    currentCalMonth += offset;
    if (currentCalMonth < 0) {
      currentCalMonth = 11;
      currentCalYear--;
    } else if (currentCalMonth > 11) {
      currentCalMonth = 0;
      currentCalYear++;
    }
  } else if (currentCalView === "week") {
    // Offset by 7 days
    const activeDate = new Date(selectedCalDate);
    activeDate.setDate(activeDate.getDate() + (offset * 7));
    selectedCalDate = activeDate.toISOString().split("T")[0];
    currentCalYear = activeDate.getFullYear();
    currentCalMonth = activeDate.getMonth();
  } else if (currentCalView === "day") {
    // Offset by 1 day
    const activeDate = new Date(selectedCalDate);
    activeDate.setDate(activeDate.getDate() + offset);
    selectedCalDate = activeDate.toISOString().split("T")[0];
    currentCalYear = activeDate.getFullYear();
    currentCalMonth = activeDate.getMonth();
  }
  renderCalendar();
}

function renderCalendar() {
  const gridContainer = document.getElementById("calendar-main-grid");
  const label = document.getElementById("cal-current-date-label");
  gridContainer.innerHTML = "";
  
  const monthNames = ["01월", "02월", "03월", "04월", "05월", "06월", "07월", "08월", "09월", "10월", "11월", "12월"];
  
  if (currentCalView === "month") {
    label.innerText = `${currentCalYear}년 ${monthNames[currentCalMonth]}`;
    renderMonthlyCalendar(gridContainer);
  } else if (currentCalView === "week") {
    // Get range of the week of selectedCalDate
    const weekRange = getWeekRange(new Date(selectedCalDate));
    label.innerText = `${weekRange.start.getFullYear()}.${String(weekRange.start.getMonth()+1).padStart(2,'0')} ~ ${weekRange.end.getFullYear()}.${String(weekRange.end.getMonth()+1).padStart(2,'0')}`;
    renderWeeklyCalendar(gridContainer, weekRange.start);
  } else if (currentCalView === "day") {
    label.innerText = selectedCalDate;
    renderDailyCalendar(gridContainer);
  }
}

// 1. Month View Renderer
function renderMonthlyCalendar(container) {
  const monthGrid = document.createElement("div");
  monthGrid.className = "calendar-month-grid";
  
  // Weekday Headers (Sun-Sat)
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const headerDiv = document.createElement("div");
  headerDiv.className = "cal-weekday-header";
  weekdays.forEach(day => {
    headerDiv.innerHTML += `<span>${day}</span>`;
  });
  monthGrid.appendChild(headerDiv);
  
  // Days Calculation
  const daysGrid = document.createElement("div");
  daysGrid.className = "cal-days-grid";
  
  const firstDayIndex = new Date(currentCalYear, currentCalMonth, 1).getDay();
  const lastDate = new Date(currentCalYear, currentCalMonth + 1, 0).getDate();
  const prevLastDate = new Date(currentCalYear, currentCalMonth, 0).getDate();
  
  // Previous month padded days
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const day = prevLastDate - i;
    const paddingMonth = currentCalMonth === 0 ? 11 : currentCalMonth - 1;
    const paddingYear = currentCalMonth === 0 ? currentCalYear - 1 : currentCalYear;
    const cellDateStr = `${paddingYear}-${String(paddingMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    
    const cell = createDayCell(day, cellDateStr, true);
    daysGrid.appendChild(cell);
  }
  
  // Current month active days
  for (let day = 1; day <= lastDate; day++) {
    const cellDateStr = `${currentCalYear}-${String(currentCalMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const cell = createDayCell(day, cellDateStr, false);
    
    if (cellDateStr === TODAY_STR) {
      cell.classList.add("today");
    }
    
    daysGrid.appendChild(cell);
  }
  
  // Next month padded days to fill 42 cells (6 rows * 7 days)
  const totalRendered = firstDayIndex + lastDate;
  const nextMonthDaysNeeded = 42 - totalRendered;
  for (let day = 1; day <= nextMonthDaysNeeded; day++) {
    const paddingMonth = currentCalMonth === 11 ? 0 : currentCalMonth + 1;
    const paddingYear = currentCalMonth === 11 ? currentCalYear + 1 : currentCalYear;
    const cellDateStr = `${paddingYear}-${String(paddingMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    
    const cell = createDayCell(day, cellDateStr, true);
    daysGrid.appendChild(cell);
  }
  
  monthGrid.appendChild(daysGrid);
  container.appendChild(monthGrid);
}

function createDayCell(dayNum, dateStr, isOtherMonth) {
  const cell = document.createElement("div");
  cell.className = `cal-day-cell ${isOtherMonth ? 'other-month' : ''}`;
  
  cell.innerHTML = `<span class="cal-day-number">${dayNum}</span>`;
  
  const eventsContainer = document.createElement("div");
  eventsContainer.className = "cal-events-container";
  
  // Find events on this day
  const dayAssignments = state.assignments.filter(a => a.due === dateStr);
  const dayExams = state.exams.filter(e => e.date === dateStr);
  
  // Render Assignments
  dayAssignments.forEach(assign => {
    const badge = document.createElement("div");
    badge.className = `cal-event-badge ${assign.status === 'completed' ? 'badge-completed' : `priority-${assign.priority}`}`;
    badge.innerText = `📄 ${assign.name}`;
    badge.title = assign.name;
    
    badge.addEventListener("click", (e) => {
      e.stopPropagation();
      showDetailModal("assignment", assign.id);
    });
    eventsContainer.appendChild(badge);
  });

  // Render Exams
  dayExams.forEach(exam => {
    const badge = document.createElement("div");
    badge.className = "cal-event-badge badge-exam";
    badge.innerText = `✍️ ${exam.name}`;
    badge.title = `${exam.name} (${exam.time})`;
    
    badge.addEventListener("click", (e) => {
      e.stopPropagation();
      showDetailModal("exam", exam.id);
    });
    eventsContainer.appendChild(badge);
  });
  
  cell.appendChild(eventsContainer);
  
  // Cell double click or click triggers day view transition
  cell.addEventListener("click", () => {
    selectedCalDate = dateStr;
    currentCalYear = new Date(dateStr).getFullYear();
    currentCalMonth = new Date(dateStr).getMonth();
    // highlight cell
    document.querySelectorAll(".cal-day-cell").forEach(c => c.classList.remove("today"));
    cell.classList.add("today");
  });
  
  cell.addEventListener("dblclick", () => {
    selectedCalDate = dateStr;
    document.querySelector("[data-view='day']").click();
  });
  
  return cell;
}

// 2. Week View Renderer
function renderWeeklyCalendar(container, startOfWeekDate) {
  const weekGrid = document.createElement("div");
  weekGrid.className = "calendar-week-container";
  
  const dayLabels = ["일", "월", "화", "수", "목", "금", "토"];
  let cursor = new Date(startOfWeekDate);
  
  for (let i = 0; i < 7; i++) {
    const dateStr = cursor.toISOString().split("T")[0];
    const isToday = dateStr === TODAY_STR;
    
    const row = document.createElement("div");
    row.className = `cal-week-row ${isToday ? 'today' : ''}`;
    
    row.innerHTML = `
      <div class="cal-week-dayinfo">
        <span class="day-num">${cursor.getDate()}</span>
        <span class="day-name">${dayLabels[i]}요일</span>
      </div>
    `;
    
    const eventsDiv = document.createElement("div");
    eventsDiv.className = "cal-week-events";
    
    // Grab events
    const dayAssignments = state.assignments.filter(a => a.due === dateStr);
    const dayExams = state.exams.filter(e => e.date === dateStr);
    
    dayAssignments.forEach(assign => {
      const badge = document.createElement("span");
      badge.className = `cal-event-badge ${assign.status === 'completed' ? 'badge-completed' : `priority-${assign.priority}`}`;
      badge.innerText = `📄 과제: ${assign.name}`;
      badge.addEventListener("click", () => showDetailModal("assignment", assign.id));
      eventsDiv.appendChild(badge);
    });

    dayExams.forEach(exam => {
      const badge = document.createElement("span");
      badge.className = "cal-event-badge badge-exam";
      badge.innerText = `✍️ 시험: ${exam.name} (${exam.time})`;
      badge.addEventListener("click", () => showDetailModal("exam", exam.id));
      eventsDiv.appendChild(badge);
    });
    
    row.appendChild(eventsDiv);
    
    row.addEventListener("click", () => {
      selectedCalDate = dateStr;
    });
    
    weekGrid.appendChild(row);
    
    // Increment day
    cursor.setDate(cursor.getDate() + 1);
  }
  
  container.appendChild(weekGrid);
}

// 3. Day View Renderer
function renderDailyCalendar(container) {
  const dayWrapper = document.createElement("div");
  dayWrapper.className = "calendar-day-container";
  
  dayWrapper.innerHTML = `<h3 class="cal-day-detail-header">${formatKoreanDate(selectedCalDate)} 일정 상세</h3>`;
  
  const listDiv = document.createElement("div");
  listDiv.className = "cal-day-event-list";
  
  const dayAssignments = state.assignments.filter(a => a.due === selectedCalDate);
  const dayExams = state.exams.filter(e => e.date === selectedCalDate);
  
  if (dayAssignments.length === 0 && dayExams.length === 0) {
    listDiv.innerHTML = `
      <div class="list-empty">
        <i class="fa-solid fa-mug-hot"></i>
        <p>오늘 등록된 과제나 시험 일정이 없습니다. 멋진 여유를 즐기세요!</p>
      </div>
    `;
    dayWrapper.appendChild(listDiv);
    container.appendChild(dayWrapper);
    return;
  }
  
  // Render Assignments
  dayAssignments.forEach(assign => {
    const course = state.courses.find(c => c.id === assign.courseId);
    const courseName = course ? course.name : "과목 정보 없음";
    const statusText = assign.status === "completed" ? "완료" : assign.status === "in-progress" ? "진행 중" : "시작 전";
    
    const div = document.createElement("div");
    div.className = `schedule-card glass-panel ${assign.status === 'completed' ? 'completed' : ''}`;
    div.innerHTML = `
      <div class="schedule-card-left">
        <div class="schedule-card-info">
          <div class="schedule-title-row">
            <span class="schedule-title">📄 [과제] ${escapeHtml(assign.name)}</span>
            <span class="badge badge-course">${escapeHtml(courseName)}</span>
            <span class="badge badge-priority ${assign.priority}">${assign.priority === 'high' ? '높음' : assign.priority === 'normal' ? '보통' : '낮음'}</span>
            <span class="badge badge-status ${assign.status}">${statusText}</span>
          </div>
          <p class="schedule-desc">${escapeHtml(assign.desc || '설명 없음')}</p>
        </div>
      </div>
      <div class="schedule-card-right">
        <button class="btn btn-secondary" onclick="showDetailModal('assignment', '${assign.id}')">상세 보기</button>
      </div>
    `;
    listDiv.appendChild(div);
  });

  // Render Exams
  dayExams.forEach(exam => {
    const course = state.courses.find(c => c.id === exam.courseId);
    const courseName = course ? course.name : "과목 정보 없음";
    
    const div = document.createElement("div");
    div.className = "schedule-card glass-panel";
    div.innerHTML = `
      <div class="schedule-card-left">
        <div class="schedule-card-info">
          <div class="schedule-title-row">
            <span class="schedule-title">✍️ [시험] ${escapeHtml(exam.name)}</span>
            <span class="badge badge-course">${escapeHtml(courseName)}</span>
            <span class="badge badge-course" style="color:var(--color-info); border-color:rgba(59,130,246,0.3)">시험</span>
          </div>
          <p class="schedule-desc"><i class="fa-regular fa-clock"></i> 시험 시간: ${exam.time}</p>
        </div>
      </div>
      <div class="schedule-card-right">
        <button class="btn btn-secondary" onclick="showDetailModal('exam', '${exam.id}')">상세 보기</button>
      </div>
    `;
    listDiv.appendChild(div);
  });
  
  dayWrapper.appendChild(listDiv);
  container.appendChild(dayWrapper);
}

// Weekly Date Helpers
function getWeekRange(date) {
  const current = new Date(date);
  const start = new Date(current.setDate(current.getDate() - current.getDay())); // Sunday
  const end = new Date(current.setDate(current.getDate() + 6)); // Saturday
  return { start, end };
}

// ==================== SECURITY & ESCAPE HELPER ====================
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
