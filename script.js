document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const form = document.getElementById('task-form');
    const input = document.getElementById('task-input');
    const taskList = document.getElementById('task-list');
    const loadingEl = document.getElementById('loading');
    const taskCountEl = document.getElementById('task-count');
    const clearCompletedBtn = document.getElementById('clear-completed');
    const filterBtns = document.querySelectorAll('.filter-btn');

    // API URL
    const API_URL = '/api/tasks';

    // State
    let tasks = [];
    let currentFilter = 'all';

    // Initialize
    fetchTasks();

    // Event Listeners
    form.addEventListener('submit', handleAddTask);
    taskList.addEventListener('click', handleTaskActions);
    clearCompletedBtn.addEventListener('click', clearCompletedTasks);
    
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.filter;
            renderTasks();
        });
    });

    // --- Actions ---

    async function fetchTasks() {
        showLoading(true);
        try {
            const response = await fetch(API_URL);
            tasks = await response.json();
            renderTasks();
        } catch (error) {
            console.error('Error fetching tasks:', error);
            showError('Failed to load tasks');
        } finally {
            showLoading(false);
        }
    }

    async function handleAddTask(e) {
        e.preventDefault();
        
        const text = input.value.trim();
        if (!text) return;
        
        // Optimistic UI update
        const tempId = Date.now();
        const newTask = { id: tempId, text, completed: false };
        tasks.push(newTask);
        
        // Adjust filter if needed to see the new task
        if (currentFilter === 'completed') {
            document.querySelector('[data-filter="all"]').click();
        } else {
            renderTasks();
        }
        
        input.value = '';
        input.focus();

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
            });
            
            if (!response.ok) throw new Error('Network response was not ok');
            
            const savedTask = await response.json();
            
            // Update temp item with real id
            tasks = tasks.map(t => t.id === tempId ? savedTask : t);
        } catch (error) {
            console.error('Error adding task:', error);
            // Revert optimistic update
            tasks = tasks.filter(t => t.id !== tempId);
            renderTasks();
            showError('Failed to add task');
        }
    }

    async function handleTaskActions(e) {
        const item = e.target.closest('.task-item');
        if (!item) return;

        const id = parseInt(item.dataset.id);

        if (e.target.closest('.checkbox-container') || e.target.closest('.complete-btn')) {
            toggleTask(id, item);
        } else if (e.target.closest('.delete-btn')) {
            deleteTask(id, item);
        }
    }

    async function toggleTask(id, itemEl) {
        const task = tasks.find(t => t.id === id);
        if (!task) return;

        const newStatus = !task.completed;
        
        // Optimistic UI update
        task.completed = newStatus;
        if (newStatus) {
            itemEl.classList.add('completed');
        } else {
            itemEl.classList.remove('completed');
        }
        
        updateStats();

        // If filter is active/completed, we might need to fade it out
        if ((currentFilter === 'active' && newStatus) || 
            (currentFilter === 'completed' && !newStatus)) {
            setTimeout(() => renderTasks(), 300); // Wait for transition
        }

        try {
            await fetch(`${API_URL}/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ completed: newStatus })
            });
        } catch (error) {
            console.error('Error updating task:', error);
            // Revert
            task.completed = !newStatus;
            renderTasks();
        }
    }

    async function deleteTask(id, itemEl) {
        // Animate out
        itemEl.classList.add('removing');
        
        // Wait for animation to finish before removing from state
        setTimeout(async () => {
            // Optimistic update
            const oldTasks = [...tasks];
            tasks = tasks.filter(t => t.id !== id);
            renderTasks();

            try {
                await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
            } catch (error) {
                console.error('Error deleting task:', error);
                // Revert
                tasks = oldTasks;
                renderTasks();
            }
        }, 300); // 300ms matches css animation fadeOut
    }

    async function clearCompletedTasks() {
        const completedTasks = tasks.filter(t => t.completed);
        if (completedTasks.length === 0) return;

        // Animate all completed items out
        const items = taskList.querySelectorAll('.task-item.completed');
        items.forEach(item => item.classList.add('removing'));

        setTimeout(async () => {
            // Optimistic update
            const oldTasks = [...tasks];
            tasks = tasks.filter(t => !t.completed);
            renderTasks();

            // Make parallel delete requests
            try {
                await Promise.all(
                    completedTasks.map(task => 
                        fetch(`${API_URL}/${task.id}`, { method: 'DELETE' })
                    )
                );
            } catch (error) {
                console.error('Error clearing tasks:', error);
                // We'll just fetch fresh state on error to be safe
                fetchTasks();
            }
        }, 300);
    }

    // --- Rendering UI ---

    function renderTasks() {
        taskList.innerHTML = '';
        
        const filteredTasks = tasks.filter(task => {
            if (currentFilter === 'active') return !task.completed;
            if (currentFilter === 'completed') return task.completed;
            return true;
        });

        if (filteredTasks.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'empty-state';
            emptyState.style.textAlign = 'center';
            emptyState.style.padding = '2rem 0';
            emptyState.style.color = 'var(--text-secondary)';
            emptyState.innerHTML = `<p>${getEmptyMessage()}</p>`;
            taskList.appendChild(emptyState);
        } else {
            filteredTasks.forEach(task => {
                const li = document.createElement('li');
                li.className = `task-item ${task.completed ? 'completed' : ''}`;
                li.dataset.id = task.id;
                
                li.innerHTML = `
                    <label class="checkbox-container">
                        <input type="checkbox" ${task.completed ? 'checked' : ''}>
                        <span class="checkmark"></span>
                    </label>
                    <span class="task-text">${escapeHTML(task.text)}</span>
                    <div class="task-actions">
                        <button class="complete-btn" aria-label="Toggle completion" title="Toggle completion">
                            <i class="fas ${task.completed ? 'fa-undo' : 'fa-check'}"></i>
                        </button>
                        <button class="delete-btn" aria-label="Delete task" title="Delete task">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </div>
                `;
                
                taskList.appendChild(li);
            });
        }

        updateStats();
    }

    function updateStats() {
        const activeCount = tasks.filter(t => !t.completed).length;
        const completedCount = tasks.length - activeCount;
        
        taskCountEl.textContent = `${activeCount} task${activeCount !== 1 ? 's' : ''} left`;
        
        if (completedCount > 0) {
            clearCompletedBtn.classList.remove('hidden');
        } else {
            clearCompletedBtn.classList.add('hidden');
        }
    }

    function showLoading(show) {
        if (show) {
            loadingEl.classList.remove('hidden');
            taskList.classList.add('hidden');
        } else {
            loadingEl.classList.add('hidden');
            taskList.classList.remove('hidden');
        }
    }

    function getEmptyMessage() {
        if (currentFilter === 'active') return "No active tasks.";
        if (currentFilter === 'completed') return "No completed tasks yet.";
        return "You're all caught up!";
    }

    function showError(msg) {
        // Simple error flash using input placeholder
        const origPlaceholder = input.placeholder;
        input.placeholder = msg;
        input.classList.add('error');
        input.style.borderColor = 'var(--danger)';
        setTimeout(() => {
            input.placeholder = origPlaceholder;
            input.style.borderColor = '';
        }, 3000);
    }

    // Utility to prevent XSS
    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
});
