import React, { useState, useEffect, useMemo } from 'react';
import './ToDoList.css';

const BASE_URL = 'http://127.0.0.1:8000';
const API = (path = '') => `${BASE_URL}/api/Task${path}`;

const trimSpaces = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

// Map server Task { id, Title, Description } -> client task { id, title, description, completed }
const mapFromServer = (t) => ({
  id: t.id,
  title: t.Title ?? t.title ?? '',
  description: t.Description ?? t.description ?? '',
  // completed isn't in your API; keep ephemeral on client
  completed: false,
});

// If in future your API returns lowercase fields, keep a guard:
const mapArray = (arr) => Array.isArray(arr) ? arr.map(mapFromServer) : [];

export default function ToDoList() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editIndex, setEditIndex] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const [page, setPage] = useState(1);
  const perPage = 5;

  // Load from API
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(API(), { headers: { Accept: 'application/json' } });
        const data = await res.json();
        setTasks(mapArray(data));
      } catch (e) {
        console.error(e);
        setError('Failed to load tasks.');
      }
    };
    load();
  }, []);

  // Optional local cache
  useEffect(() => {
    localStorage.setItem('tasks', JSON.stringify(tasks));
  }, [tasks]);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return tasks.filter(t => {
      const byStatus = filter === 'all' ? true : filter === 'completed' ? t.completed : !t.completed;
      const bySearch = !keyword || `${t.title} ${t.description}`.toLowerCase().includes(keyword);
      return byStatus && bySearch;
    });
  }, [tasks, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const start = (page - 1) * perPage;
  const visible = filtered.slice(start, start + perPage);
  useEffect(() => setPage(1), [filter, search]);

  const addTask = async () => {
    const clean = trimSpaces(title);
    if (!clean) {
      setError('Title is required!');
      return;
    }
    setBusy(true);
    try {
      // POST with query string (Title/Description)
      const url = API(`?Title=${encodeURIComponent(clean)}&Description=${encodeURIComponent(trimSpaces(desc) || '')}`);
      const res = await fetch(url, { method: 'POST', headers: { Accept: 'application/json' } });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data === 'object' ? (data.message || 'Create failed') : 'Create failed');

      const task = mapFromServer(data);
      setTasks(prev => [task, ...prev]); // newest first
      setTitle('');
      setDesc('');
      setError('');
      setPage(1);
    } catch (e) {
      console.error(e);
      setError('Could not add task. Check API route/params.');
    } finally {
      setBusy(false);
    }
  };

  const removeTask = async (id) => {
    setBusy(true);
    try {
      const res = await fetch(API(`/${id}`), { method: 'DELETE', headers: { Accept: 'application/json' } });
      // your API might return 200/204
      if (!res.ok && res.status !== 204) throw new Error('Delete failed');
      setTasks(prev => prev.filter(t => t.id !== id));
      if (page > Math.ceil(Math.max(1, (filtered.length - 1)) / perPage)) setPage(Math.max(1, page - 1));
    } catch (e) {
      console.error(e);
      setError('Could not delete. Check API route.');
    } finally {
      setBusy(false);
    }
  };

  const updateTask = async (id, nextTitle, nextDesc) => {
    setBusy(true);
    try {
      // PUT with query string (Title/Description)
      const url = API(`/${id}?Title=${encodeURIComponent(nextTitle)}&Description=${encodeURIComponent(nextDesc || '')}`);
      const res = await fetch(url, { method: 'PUT', headers: { Accept: 'application/json' } });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data === 'object' ? (data.message || 'Update failed') : 'Update failed');

      // map response back (in case server returns PascalCase)
      const saved = mapFromServer(data);
      // keep local completed flag
      setTasks(prev => prev.map(t => (t.id === id ? { ...saved, completed: t.completed } : t)));
    } catch (e) {
      console.error(e);
      setError('Could not update. Check API route/params.');
    } finally {
      setBusy(false);
    }
  };

  const toggleComplete = (id, current) => {
    // local-only since API doesn’t support "completed"
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, completed: !current } : t)));
  };

  const moveUp = (id) => {
    setTasks(prev => {
      const idx = prev.findIndex(t => t.id === id);
      if (idx > 0) {
        const arr = [...prev];
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        return arr;
      }
      return prev;
    });
  };

  const moveDown = (id) => {
    setTasks(prev => {
      const idx = prev.findIndex(t => t.id === id);
      if (idx !== -1 && idx < prev.length - 1) {
        const arr = [...prev];
        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
        return arr;
      }
      return prev;
    });
  };

  const startEditing = (id) => {
    const idx = tasks.findIndex(t => t.id === id);
    if (idx !== -1) {
      setEditIndex(idx);
      setEditTitle(tasks[idx].title);
      setEditDesc(tasks[idx].description || '');
    }
  };

  const saveEdit = () => {
    const clean = trimSpaces(editTitle);
    if (!clean) {
      setError('Title is required!');
      return;
    }
    const id = tasks[editIndex].id;
    updateTask(id, clean, trimSpaces(editDesc));
    setEditIndex(null);
    setEditTitle('');
    setEditDesc('');
    setError('');
  };

  const incompleteCount = tasks.filter(t => !t.completed).length;

  return (
    <div className="container">
      <h1>🌸 To-Do List</h1>

      <div className="input-sec">
        <input
          type="text"
          placeholder="Enter title..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => setTitle(trimSpaces(title))}
          disabled={busy}
        />
        <input
          type="text"
          placeholder="Enter description (optional)..."
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={() => setDesc(trimSpaces(desc))}
          disabled={busy}
        />
        <button onClick={addTask} disabled={busy}>Add</button>
      </div>
      {error && <p className="errors">{error}</p>}

      <div className="filters">
        <div className="search-sec">
          <input
            type="text"
            placeholder="Search tasks…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={busy}
          />
        </div>
        <div className="filter-buttons">
          <button onClick={() => setFilter('all')}>All</button>
          <button onClick={() => setFilter('completed')}>Completed</button>
          <button onClick={() => setFilter('incomplete')}>Incomplete</button>
        </div>
        <span className="counter">Incomplete: {incompleteCount}</span>
      </div>

      <ul className="task-list">
        {visible.map(task => (
          <li key={task.id} className={task.completed ? 'completed' : ''}>
            {editIndex !== null && tasks[editIndex]?.id === task.id ? (
              <>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onBlur={() => setEditTitle(trimSpaces(editTitle))}
                  placeholder="Edit title..."
                  disabled={busy}
                />
                <input
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  onBlur={() => setEditDesc(trimSpaces(editDesc))}
                  placeholder="Edit description..."
                  disabled={busy}
                />
                <button onClick={saveEdit} disabled={busy}>Save</button>
              </>
            ) : (
              <>
                <strong className="task-title">{task.title}</strong>
                <p className="task-desc">{task.description}</p>
                <div className="btn-group">
                  <button onClick={() => toggleComplete(task.id, task.completed)} disabled={busy}>
                    {task.completed ? 'Undo' : 'Complete'}
                  </button>
                  <button onClick={() => startEditing(task.id)} disabled={busy}>Edit</button>
                  <button onClick={() => removeTask(task.id)} disabled={busy}>Delete</button>
                  <button onClick={() => moveUp(task.id)} disabled={busy}>↑</button>
                  <button onClick={() => moveDown(task.id)} disabled={busy}>↓</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="pagination">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || busy}>
            ◀ Prev
          </button>
          <span>Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages || busy}>
            Next ▶
          </button>
        </div>
      )}
    </div>
  );
}
