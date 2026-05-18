document.addEventListener('DOMContentLoaded', () => {
    // State
    let isLoggedIn = window.INITIAL_LOGGED_IN;
    let tasks = [];
    let currentUsername = document.getElementById('current-username').textContent.trim();
    let socket = null;

    // Filters State
    let searchTerm = '';
    let filterCategory = 'All';
    let filterPriority = 'All';

    // DOM Elements
    const authView = document.getElementById('auth-view');
    const mainView = document.getElementById('main-view');
    const authForm = document.getElementById('auth-form');
    const authError = document.getElementById('auth-error');
    const logoutBtn = document.getElementById('logout-btn');
    
    // Task Form Elements
    const taskForm = document.getElementById('task-form');
    const taskTitleInput = document.getElementById('task-title');
    const taskDescInput = document.getElementById('task-desc');
    const taskCategoryInput = document.getElementById('task-category');
    const taskPriorityInput = document.getElementById('task-priority');
    const taskDueInput = document.getElementById('task-due');
    
    // Filters Elements
    const searchInput = document.getElementById('search-input');
    const filterCatSelect = document.getElementById('filter-category');
    const filterPrioSelect = document.getElementById('filter-priority');

    const lists = {
        'todo': document.getElementById('list-todo'),
        'in-progress': document.getElementById('list-in-progress'),
        'done': document.getElementById('list-done')
    };
    
    const counts = {
        'todo': document.getElementById('count-todo'),
        'in-progress': document.getElementById('count-in-progress'),
        'done': document.getElementById('count-done')
    };
    
    const statTotal = document.getElementById('stat-total');
    const statDone = document.getElementById('stat-done');
    
    // Edit Modal Elements
    const editModal = document.getElementById('edit-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const editForm = document.getElementById('edit-form');
    const editTaskId = document.getElementById('edit-task-id');
    const editTaskTitle = document.getElementById('edit-task-title');
    const editTaskDesc = document.getElementById('edit-task-desc');
    const editTaskStatus = document.getElementById('edit-task-status');
    const editTaskCategory = document.getElementById('edit-task-category');
    const editTaskPriority = document.getElementById('edit-task-priority');
    const editTaskDue = document.getElementById('edit-task-due');
    const deleteTaskBtn = document.getElementById('delete-task-btn');
    const toastContainer = document.getElementById('toast-container');
// Initialize
const savedUser = localStorage.getItem('loggedInUser');

if (savedUser) {

    isLoggedIn = true;

    currentUsername = savedUser;

    document.getElementById('current-username').textContent = savedUser;

    authView.classList.add('hidden');
    mainView.classList.remove('hidden');

    initApp();
}

    // --- Auth Logic ---
authForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    if (!username || !password) {
        authError.textContent = 'Please fill all fields';
        return;
    }

    // Check existing user
    const storedUser = localStorage.getItem(username);

    if (storedUser) {

        const userData = JSON.parse(storedUser);

        if (userData.password === password) {

            currentUsername = username;

            localStorage.setItem('loggedInUser', username);

            document.getElementById('current-username').textContent = currentUsername;

            isLoggedIn = true;

            authView.classList.add('hidden');
            mainView.classList.remove('hidden');

            initApp();

            showToast('Login Successful', 'success');

        } else {

            authError.textContent = 'Incorrect Password';

        }

    } else {

        // Register new user
        const user = {
            username: username,
            password: password
        };

        localStorage.setItem(username, JSON.stringify(user));

        localStorage.setItem('loggedInUser', username);

        currentUsername = username;

        document.getElementById('current-username').textContent = currentUsername;

        isLoggedIn = true;

        authView.classList.add('hidden');
        mainView.classList.remove('hidden');

        initApp();

        showToast('Account Created Successfully', 'success');
    }
});

logoutBtn.addEventListener('click', () => {

    localStorage.removeItem('loggedInUser');

    isLoggedIn = false;

    mainView.classList.add('hidden');
    authView.classList.remove('hidden');

    document.getElementById('username').value = '';
    document.getElementById('password').value = '';

    authError.textContent = '';

    showToast('Logged out successfully', 'info');
});

    // --- Core App Logic ---
    function initApp() {
        fetchTasks();
        initSocket();
        initDragAndDrop();
    }

    function initSocket() {
        if (socket) socket.disconnect();
        socket = io();
        
        socket.on('task_created', (task) => {
            if (!tasks.find(t => t.id === task.id)) {
                tasks.push(task);
                renderTasks();
            }
        });
        
        socket.on('task_updated', (updatedTask) => {
            const index = tasks.findIndex(t => t.id === updatedTask.id);
            if (index !== -1) {
                tasks[index] = updatedTask;
                renderTasks();
            }
        });
        
        socket.on('task_deleted', (data) => {
            tasks = tasks.filter(t => t.id !== data.id);
            renderTasks();
        });
    }

    async function fetchTasks() {
        try {
            const res = await fetch('/api/tasks');
            if (res.ok) {
                tasks = await res.json();
                renderTasks();
            }
        } catch (err) {
            showToast('Failed to load tasks', 'error');
        }
    }

    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = taskTitleInput.value.trim();
        const description = taskDescInput.value.trim();
        const category = taskCategoryInput.value;
        const priority = taskPriorityInput.value;
        const due_date = taskDueInput.value;

        if (!title) return;
        
        try {
            const res = await fetch('/api/tasks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, description, category, priority, due_date })
            });
            if (res.ok) {
                const newTask = await res.json();
                if (!tasks.find(t => t.id === newTask.id)) {
                    tasks.push(newTask);
                    renderTasks();
                }
                taskForm.reset();
                showToast('Task created', 'success');
            }
        } catch (err) {
            showToast('Error creating task', 'error');
        }
    });

    // --- Filtering ---
    searchInput.addEventListener('input', (e) => {
        searchTerm = e.target.value.toLowerCase();
        renderTasks();
    });

    filterCatSelect.addEventListener('change', (e) => {
        filterCategory = e.target.value;
        renderTasks();
    });

    filterPrioSelect.addEventListener('change', (e) => {
        filterPriority = e.target.value;
        renderTasks();
    });

    function renderTasks() {
        Object.values(lists).forEach(list => list.innerHTML = '');
        
        const statusCounts = { 'todo': 0, 'in-progress': 0, 'done': 0 };
        
        // Filter Logic
        let filteredTasks = tasks.filter(task => {
            const matchSearch = task.title.toLowerCase().includes(searchTerm) || task.description.toLowerCase().includes(searchTerm);
            const matchCat = filterCategory === 'All' || task.category === filterCategory;
            const matchPrio = filterPriority === 'All' || task.priority === filterPriority;
            return matchSearch && matchCat && matchPrio;
        });

        filteredTasks.forEach(task => {
            statusCounts[task.status]++;
            const taskEl = createTaskElement(task);
            if (lists[task.status]) {
                lists[task.status].appendChild(taskEl);
            }
        });
        
        Object.keys(counts).forEach(status => {
            counts[status].textContent = statusCounts[status];
        });
        
        statTotal.textContent = filteredTasks.length;
        statDone.textContent = statusCounts['done'];
    }

    function getCountdown(dueDateStr) {
        if (!dueDateStr) return '';
        const due = new Date(dueDateStr);
        const now = new Date();
        const diff = due - now;
        
        if (diff < 0) return '<i class="fa-solid fa-triangle-exclamation"></i> Overdue';
        
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        
        if (days > 0) return `<i class="fa-regular fa-clock"></i> Due in ${days}d ${hours}h`;
        if (hours > 0) return `<i class="fa-regular fa-clock"></i> Due in ${hours}h`;
        return `<i class="fa-regular fa-clock"></i> Due soon`;
    }

    function createTaskElement(task) {
        const div = document.createElement('div');
        div.className = 'task-card';
        div.draggable = true;
        div.dataset.id = task.id;
        
        const catClass = `badge-cat-${(task.category || 'personal').toLowerCase()}`;
        const prioClass = `badge-prio-${(task.priority || 'medium').toLowerCase()}`;
        
        const countdownText = getCountdown(task.due_date);
        const isUrgent = countdownText.includes('Overdue') || countdownText.includes('Due soon');

        div.innerHTML = `
            <div class="badge-container">
                <span class="badge ${catClass}">${escapeHTML(task.category || 'Personal')}</span>
                <span class="badge ${prioClass}">${escapeHTML(task.priority || 'Medium')}</span>
            </div>
            <h4>${escapeHTML(task.title)}</h4>
            <p>${escapeHTML(task.description)}</p>
            <div class="task-footer">
                <span class="due-countdown ${isUrgent ? 'urgent' : ''}">${countdownText}</span>
                <div class="task-actions">
                    <button class="edit-btn" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button class="del-btn" title="Delete"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `;
        
        div.addEventListener('dragstart', handleDragStart);
        div.addEventListener('dragend', handleDragEnd);
        
        div.querySelector('.edit-btn').addEventListener('click', () => openEditModal(task));
        div.querySelector('.del-btn').addEventListener('click', () => deleteTask(task.id));
        
        return div;
    }

    // --- Modal Logic ---
    function openEditModal(task) {
        editTaskId.value = task.id;
        editTaskTitle.value = task.title;
        editTaskDesc.value = task.description;
        editTaskStatus.value = task.status;
        editTaskCategory.value = task.category || 'Personal';
        editTaskPriority.value = task.priority || 'Medium';
        editTaskDue.value = task.due_date || '';
        
        editModal.classList.remove('hidden');
    }

    closeModalBtn.addEventListener('click', () => {
        editModal.classList.add('hidden');
    });

    editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = editTaskId.value;
        const title = editTaskTitle.value.trim();
        const description = editTaskDesc.value.trim();
        const status = editTaskStatus.value;
        const category = editTaskCategory.value;
        const priority = editTaskPriority.value;
        const due_date = editTaskDue.value;
        
        try {
            const res = await fetch(`/api/tasks/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, description, status, category, priority, due_date })
            });
            
            if (res.ok) {
                const updatedTask = await res.json();
                const index = tasks.findIndex(t => t.id === id);
                if (index !== -1) {
                    tasks[index] = updatedTask;
                    renderTasks();
                }
                editModal.classList.add('hidden');
                showToast('Task updated', 'success');
            }
        } catch (err) {
            showToast('Error updating task', 'error');
        }
    });

    deleteTaskBtn.addEventListener('click', async () => {
        const id = editTaskId.value;
        await deleteTask(id);
        editModal.classList.add('hidden');
    });

    async function deleteTask(id) {
        if (!confirm('Are you sure you want to delete this task?')) return;
        
        try {
            const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
            if (res.ok) {
                tasks = tasks.filter(t => t.id !== id);
                renderTasks();
                showToast('Task deleted', 'info');
            }
        } catch (err) {
            showToast('Error deleting task', 'error');
        }
    }

    // --- Drag and Drop ---
    let draggedTask = null;

    function handleDragStart(e) {
        draggedTask = this;
        setTimeout(() => this.style.opacity = '0.5', 0);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.dataset.id);
    }

    function handleDragEnd() {
        this.style.opacity = '1';
        draggedTask = null;
        Object.values(lists).forEach(list => list.classList.remove('drag-over'));
    }

    function initDragAndDrop() {
        Object.values(lists).forEach(list => {
            list.addEventListener('dragover', (e) => {
                e.preventDefault();
                list.classList.add('drag-over');
            });
            
            list.addEventListener('dragleave', () => {
                list.classList.remove('drag-over');
            });
            
            list.addEventListener('drop', async (e) => {
                e.preventDefault();
                list.classList.remove('drag-over');
                
                const taskId = e.dataTransfer.getData('text/plain');
                const newStatus = list.dataset.status;
                
                const task = tasks.find(t => t.id === taskId);
                if (task && task.status !== newStatus) {
                    task.status = newStatus;
                    renderTasks();
                    
                    try {
                        await fetch(`/api/tasks/${taskId}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: newStatus })
                        });
                    } catch (err) {
                        fetchTasks(); 
                    }
                }
            });
        });
    }

    // --- Utils ---
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let icon = 'fa-info-circle';
        if (type === 'success') icon = 'fa-check-circle';
        if (type === 'error') icon = 'fa-exclamation-circle';
        
        toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
        toastContainer.appendChild(toast);
        
        setTimeout(() => {
            if (toastContainer.contains(toast)) {
                toastContainer.removeChild(toast);
            }
        }, 3000);
    }

    function escapeHTML(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
    
    // Auto-update countdowns every minute
    setInterval(renderTasks, 60000);
});
