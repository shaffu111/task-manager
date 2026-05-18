from flask import Flask, render_template, request, jsonify, session
from flask_socketio import SocketIO, emit
import uuid

app = Flask(__name__)
app.config['SECRET_KEY'] = 'super-secret-key-task-manager'
socketio = SocketIO(app, cors_allowed_origins="*")

users = {}  
tasks = {}

@app.route('/')
def index():
    if 'username' not in session:
        return render_template('index.html', logged_in=False)
    return render_template('index.html', logged_in=True, username=session['username'])

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({'success': False, 'message': 'Username and password required'}), 400
    if username in users:
        if users[username] != password:
            return jsonify({'success': False, 'message': 'Invalid credentials'}), 401
    else:
        users[username] = password
    session['username'] = username
    return jsonify({'success': True, 'username': username})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.pop('username', None)
    return jsonify({'success': True})

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    user_tasks = [task for task in tasks.values() if task['user'] == session['username']]
    return jsonify(user_tasks)

@app.route('/api/tasks', methods=['POST'])
def create_task():
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json
    task_id = str(uuid.uuid4())
    task = {
        'id': task_id,
        'title': data.get('title', 'Untitled'),
        'description': data.get('description', ''),
        'status': 'todo',
        'category': data.get('category', 'Personal'),
        'priority': data.get('priority', 'Medium'),
        'due_date': data.get('due_date', ''),
        'user': session['username']
    }
    tasks[task_id] = task
    socketio.emit('task_created', task, to=session['username'])
    return jsonify(task), 201

@app.route('/api/tasks/<task_id>', methods=['PUT'])
def update_task(task_id):
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    if task_id not in tasks or tasks[task_id]['user'] != session['username']:
        return jsonify({'error': 'Task not found or unauthorized'}), 404
    data = request.json
    for field in ['title', 'description', 'status', 'category', 'priority', 'due_date']:
        if field in data:
            tasks[task_id][field] = data[field]
    socketio.emit('task_updated', tasks[task_id], to=session['username'])
    return jsonify(tasks[task_id])

@app.route('/api/tasks/<task_id>', methods=['DELETE'])
def delete_task(task_id):
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    if task_id not in tasks or tasks[task_id]['user'] != session['username']:
        return jsonify({'error': 'Task not found or unauthorized'}), 404
    del tasks[task_id]
    socketio.emit('task_deleted', {'id': task_id}, to=session['username'])
    return jsonify({'success': True})

@socketio.on('connect')
def handle_connect():
    if 'username' in session:
        from flask_socketio import join_room
        join_room(session['username'])

if __name__ == '__main__':
    socketio.run(app, debug=True, port=5000, allow_unsafe_werkzeug=True)
