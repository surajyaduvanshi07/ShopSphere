import { useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext.jsx';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name || '');
  const [msg, setMsg] = useState('');

  const save = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/auth/profile', { name });
      setUser(data.user);
      setMsg('Saved');
    } catch (err) {
      setMsg(errMsg(err));
    }
  };

  return (
    <form className="auth-box" onSubmit={save}>
      <h2>My account</h2>
      <label>Name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} />
      <label>Email</label>
      <input value={user.email || '-'} disabled />
      <label>Phone</label>
      <input value={user.phone || '-'} disabled />
      <button className="primary">Save</button>
      {msg && <p className="muted">{msg}</p>}
    </form>
  );
}
