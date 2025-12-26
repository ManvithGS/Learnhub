import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  Plus,
  Users,
  MessageSquare,
  BookOpen,
  ArrowRight,
  Copy,
  Check,
  School,
  Hash
} from 'lucide-react';
import Layout from '../components/Layout';

const API_URL = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Dashboard() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [newClassroom, setNewClassroom] = useState({ name: '', subject: '', description: '' });
  const [inviteCode, setInviteCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);

  useEffect(() => {
    fetchClassrooms();
  }, []);

  const fetchClassrooms = async () => {
    try {
      const response = await axios.get(`${API_URL}/classrooms`);
      setClassrooms(response.data);
    } catch (error) {
      toast.error('Failed to fetch classrooms');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClassroom = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post(`${API_URL}/classrooms`, newClassroom);
      setClassrooms([...classrooms, response.data]);
      setCreateOpen(false);
      setNewClassroom({ name: '', subject: '', description: '' });
      toast.success('Classroom created successfully!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to create classroom');
    }
  };

  const handleJoinClassroom = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post(`${API_URL}/classrooms/join`, {
        invite_code: inviteCode.toUpperCase()
      });
      setClassrooms([...classrooms, response.data]);
      setJoinOpen(false);
      setInviteCode('');
      toast.success(`Joined ${response.data.name}!`);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Invalid invite code');
    }
  };

  const copyInviteCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
    toast.success('Invite code copied!');
  };

  return (
    <Layout>
      <div className="p-6 md:p-8 lg:p-10" data-testid="dashboard-page">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold font-heading">
              Welcome, {user?.name?.split(' ')[0]}!
            </h1>
            <p className="text-muted-foreground mt-1">
              {user?.role === 'teacher' ? 'Manage your classrooms and discussions' : 'Join discussions and collaborate'}
            </p>
          </div>
          <div className="flex gap-3">
            {user?.role === 'teacher' ? (
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-2 btn-glow" data-testid="create-classroom-btn">
                    <Plus className="w-4 h-4" />
                    Create Classroom
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="font-heading">Create a Classroom</DialogTitle>
                    <DialogDescription>
                      Set up a new classroom for your students to join.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateClassroom} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Classroom Name</Label>
                      <Input
                        id="name"
                        placeholder="e.g., Physics 101"
                        value={newClassroom.name}
                        onChange={(e) => setNewClassroom({ ...newClassroom, name: e.target.value })}
                        className="h-12"
                        data-testid="classroom-name-input"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="subject">Subject</Label>
                      <Input
                        id="subject"
                        placeholder="e.g., Science"
                        value={newClassroom.subject}
                        onChange={(e) => setNewClassroom({ ...newClassroom, subject: e.target.value })}
                        className="h-12"
                        data-testid="classroom-subject-input"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description (optional)</Label>
                      <Textarea
                        id="description"
                        placeholder="Brief description of your classroom..."
                        value={newClassroom.description}
                        onChange={(e) => setNewClassroom({ ...newClassroom, description: e.target.value })}
                        className="resize-none"
                        data-testid="classroom-description-input"
                      />
                    </div>
                    <Button type="submit" className="w-full h-12" data-testid="create-classroom-submit">
                      Create Classroom
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            ) : (
              <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-2 btn-glow" data-testid="join-classroom-btn">
                    <Hash className="w-4 h-4" />
                    Join Classroom
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="font-heading">Join a Classroom</DialogTitle>
                    <DialogDescription>
                      Enter the invite code shared by your teacher.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleJoinClassroom} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="code">Invite Code</Label>
                      <Input
                        id="code"
                        placeholder="e.g., ABC123"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        className="h-12 text-center text-2xl font-mono tracking-widest uppercase"
                        maxLength={6}
                        data-testid="invite-code-input"
                        required
                      />
                    </div>
                    <Button type="submit" className="w-full h-12" data-testid="join-classroom-submit">
                      Join Classroom
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>

        {/* Classrooms Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader>
                  <div className="h-6 bg-muted rounded w-3/4" />
                  <div className="h-4 bg-muted rounded w-1/2 mt-2" />
                </CardHeader>
                <CardContent>
                  <div className="h-4 bg-muted rounded w-full" />
                  <div className="h-4 bg-muted rounded w-2/3 mt-2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : classrooms.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16"
          >
            <div className="w-20 h-20 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-6">
              <BookOpen className="w-10 h-10 text-muted-foreground" strokeWidth={1.5} />
            </div>
            <h2 className="text-2xl font-bold font-heading mb-2">No classrooms yet</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              {user?.role === 'teacher'
                ? 'Create your first classroom to start engaging with students.'
                : 'Ask your teacher for an invite code to join a classroom.'}
            </p>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {classrooms.map((classroom, index) => (
              <motion.div
                key={classroom.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className="group card-hover border border-border" data-testid={`classroom-card-${classroom.id}`}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <School className="w-5 h-5 text-primary" strokeWidth={1.5} />
                        </div>
                        <div>
                          <CardTitle className="font-heading text-lg">{classroom.name}</CardTitle>
                          <CardDescription>{classroom.subject}</CardDescription>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {classroom.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {classroom.description}
                      </p>
                    )}
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        <span>{classroom.member_count} members</span>
                      </div>
                    </div>
                    {user?.role === 'teacher' && classroom.teacher_id === user?.id && (
                      <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
                        <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                          Invite Code:
                        </span>
                        <code className="font-mono text-sm font-bold">{classroom.invite_code}</code>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 ml-auto"
                          onClick={() => copyInviteCode(classroom.invite_code)}
                          data-testid={`copy-invite-${classroom.id}`}
                        >
                          {copiedCode === classroom.invite_code ? (
                            <Check className="w-3 h-3 text-success" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </Button>
                      </div>
                    )}
                    <Link to={`/classroom/${classroom.id}`}>
                      <Button
                        variant="outline"
                        className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                        data-testid={`enter-classroom-${classroom.id}`}
                      >
                        Enter Classroom
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
