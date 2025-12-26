import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { ScrollArea } from '../components/ui/scroll-area';
import { Separator } from '../components/ui/separator';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  Plus,
  Search,
  Pin,
  MessageSquare,
  ThumbsUp,
  Users,
  ArrowLeft,
  Clock,
  TrendingUp,
  BarChart3,
  Copy,
  Check
} from 'lucide-react';
import Layout from '../components/Layout';
import { formatDate } from '../lib/utils';

const API_URL = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Classroom() {
  const { classroomId } = useParams();
  const { user } = useAuth();
  const { socket, joinClassroom, leaveClassroom } = useSocket();

  const [classroom, setClassroom] = useState(null);
  const [topics, setTopics] = useState([]);
  const [members, setMembers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent');
  const [createTopicOpen, setCreateTopicOpen] = useState(false);
  const [newTopic, setNewTopic] = useState({ title: '', content: '', is_pinned: false });
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchClassroom = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/classrooms/${classroomId}`);
      setClassroom(response.data);
    } catch (error) {
      toast.error('Failed to load classroom');
    }
  }, [classroomId]);

  const fetchTopics = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('sort', sortBy);
      const response = await axios.get(`${API_URL}/classrooms/${classroomId}/topics?${params}`);
      setTopics(response.data);
    } catch (error) {
      console.error('Failed to fetch topics:', error);
    }
  }, [classroomId, searchQuery, sortBy]);

  const fetchMembers = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/classrooms/${classroomId}/members`);
      setMembers(response.data);
    } catch (error) {
      console.error('Failed to fetch members:', error);
    }
  }, [classroomId]);

  const fetchAnalytics = useCallback(async () => {
    if (user?.role === 'teacher') {
      try {
        const response = await axios.get(`${API_URL}/classrooms/${classroomId}/analytics`);
        setAnalytics(response.data);
      } catch (error) {
        console.error('Failed to fetch analytics:', error);
      }
    }
  }, [classroomId, user?.role]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchClassroom(), fetchTopics(), fetchMembers(), fetchAnalytics()]);
      setLoading(false);
    };
    loadData();
  }, [fetchClassroom, fetchTopics, fetchMembers, fetchAnalytics]);

  useEffect(() => {
    if (classroomId) {
      joinClassroom(classroomId);
      return () => leaveClassroom(classroomId);
    }
  }, [classroomId, joinClassroom, leaveClassroom]);

  useEffect(() => {
    if (!socket) return;

    const handleUserJoined = (data) => {
      setOnlineUsers(data.online_users || []);
    };

    const handleUserLeft = (data) => {
      setOnlineUsers((prev) => prev.filter((u) => u.user_id !== data.user_id));
    };

    const handleNewTopic = (data) => {
      if (data.classroom_id === classroomId) {
        setTopics((prev) => [data.topic, ...prev]);
      }
    };

    socket.on('user_joined', handleUserJoined);
    socket.on('user_left', handleUserLeft);
    socket.on('new_topic', handleNewTopic);

    return () => {
      socket.off('user_joined', handleUserJoined);
      socket.off('user_left', handleUserLeft);
      socket.off('new_topic', handleNewTopic);
    };
  }, [socket, classroomId]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      fetchTopics();
    }, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, sortBy, fetchTopics]);

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_URL}/classrooms/${classroomId}/topics`, newTopic);
      setCreateTopicOpen(false);
      setNewTopic({ title: '', content: '', is_pinned: false });
      toast.success('Topic created!');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to create topic');
    }
  };

  const handlePinTopic = async (topicId) => {
    try {
      const response = await axios.put(`${API_URL}/classrooms/${classroomId}/topics/${topicId}/pin`);
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, is_pinned: response.data.is_pinned } : t
        )
      );
      toast.success(response.data.is_pinned ? 'Topic pinned' : 'Topic unpinned');
    } catch (error) {
      toast.error('Failed to pin topic');
    }
  };

  const copyInviteCode = () => {
    if (classroom?.invite_code) {
      navigator.clipboard.writeText(classroom.invite_code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      toast.success('Invite code copied!');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-[calc(100vh-80px)]">
          <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      </Layout>
    );
  }

  const isTeacher = user?.role === 'teacher' && classroom?.teacher_id === user?.id;

  return (
    <Layout>
      <div className="h-[calc(100vh-80px)] flex" data-testid="classroom-page">
        {/* Left Sidebar - Topics List */}
        <div className="w-72 border-r border-border flex flex-col bg-card/50">
          <div className="p-4 border-b border-border">
            <Link
              to="/dashboard"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
              data-testid="back-to-dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboard
            </Link>
            <h2 className="font-bold font-heading text-lg truncate">{classroom?.name}</h2>
            <p className="text-sm text-muted-foreground">{classroom?.subject}</p>
          </div>

          <div className="p-4 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9"
                data-testid="search-topics-input"
              />
            </div>
            <Select value={sortBy} onValueChange={setSortBy}>
              <SelectTrigger className="h-9" data-testid="sort-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    Most Recent
                  </div>
                </SelectItem>
                <SelectItem value="active">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Most Active
                  </div>
                </SelectItem>
                <SelectItem value="upvoted">
                  <div className="flex items-center gap-2">
                    <ThumbsUp className="w-4 h-4" />
                    Most Upvoted
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
            <Dialog open={createTopicOpen} onOpenChange={setCreateTopicOpen}>
              <DialogTrigger asChild>
                <Button className="w-full gap-2" data-testid="create-topic-btn">
                  <Plus className="w-4 h-4" />
                  New Topic
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-heading">Create Discussion Topic</DialogTitle>
                  <DialogDescription>
                    Start a new discussion in this classroom.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateTopic} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="topic-title">Title</Label>
                    <Input
                      id="topic-title"
                      placeholder="What would you like to discuss?"
                      value={newTopic.title}
                      onChange={(e) => setNewTopic({ ...newTopic, title: e.target.value })}
                      className="h-12"
                      data-testid="topic-title-input"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="topic-content">Content</Label>
                    <Textarea
                      id="topic-content"
                      placeholder="Describe your topic or question..."
                      value={newTopic.content}
                      onChange={(e) => setNewTopic({ ...newTopic, content: e.target.value })}
                      className="min-h-[120px] resize-none"
                      data-testid="topic-content-input"
                      required
                    />
                  </div>
                  {isTeacher && (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="pin-topic"
                        checked={newTopic.is_pinned}
                        onChange={(e) => setNewTopic({ ...newTopic, is_pinned: e.target.checked })}
                        className="rounded border-border"
                        data-testid="pin-topic-checkbox"
                      />
                      <Label htmlFor="pin-topic" className="text-sm cursor-pointer">
                        Pin this topic
                      </Label>
                    </div>
                  )}
                  <Button type="submit" className="w-full h-12" data-testid="create-topic-submit">
                    Create Topic
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {topics.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No topics yet. Start a discussion!
                </div>
              ) : (
                topics.map((topic) => (
                  <Link
                    key={topic.id}
                    to={`/classroom/${classroomId}/topic/${topic.id}`}
                    data-testid={`topic-link-${topic.id}`}
                  >
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="p-3 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-start gap-2">
                        {topic.is_pinned && (
                          <Pin className="w-3 h-3 text-primary mt-1 shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate group-hover:text-primary transition-colors">
                            {topic.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" />
                              {topic.reply_count}
                            </span>
                            <span className="flex items-center gap-1">
                              <ThumbsUp className="w-3 h-3" />
                              {topic.upvote_count}
                            </span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </Link>
                ))
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Center Content */}
        <div className="flex-1 p-6 overflow-auto">
          <div className="max-w-3xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center py-16"
            >
              <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-6">
                <MessageSquare className="w-10 h-10 text-primary" strokeWidth={1.5} />
              </div>
              <h2 className="text-2xl font-bold font-heading mb-2">Select a Topic</h2>
              <p className="text-muted-foreground max-w-md mx-auto">
                Choose a topic from the sidebar to view the discussion, or create a new one to start a conversation.
              </p>
            </motion.div>
          </div>
        </div>

        {/* Right Sidebar - Info Panel */}
        <div className="w-72 border-l border-border bg-card/50 p-4 space-y-6">
          {/* Online Users */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Online ({onlineUsers.length})
            </h3>
            <div className="space-y-2">
              {onlineUsers.slice(0, 5).map((u) => (
                <div key={u.name} className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-sm truncate">{u.name}</span>
                  {u.role === 'teacher' && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 badge-teacher">
                      Teacher
                    </Badge>
                  )}
                </div>
              ))}
              {onlineUsers.length > 5 && (
                <p className="text-xs text-muted-foreground">
                  +{onlineUsers.length - 5} more
                </p>
              )}
            </div>
          </div>

          <Separator />

          {/* Classroom Info */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Classroom Info
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Members</span>
                <span className="font-medium">{classroom?.member_count}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Teacher</span>
                <span className="font-medium">{classroom?.teacher_name}</span>
              </div>
              {isTeacher && (
                <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold mb-2">
                    Invite Code
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="font-mono text-lg font-bold flex-1">
                      {classroom?.invite_code}
                    </code>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={copyInviteCode}
                      data-testid="copy-invite-code"
                    >
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Analytics for Teachers */}
          {isTeacher && analytics && (
            <>
              <Separator />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" />
                  Analytics
                </h3>
                <div className="space-y-3">
                  <Card className="p-3">
                    <div className="text-2xl font-bold">{analytics.topic_count}</div>
                    <div className="text-xs text-muted-foreground">Total Topics</div>
                  </Card>
                  <Card className="p-3">
                    <div className="text-2xl font-bold">{analytics.message_count}</div>
                    <div className="text-xs text-muted-foreground">Total Messages</div>
                  </Card>
                  {analytics.participation?.length > 0 && (
                    <div>
                      <p className="text-xs text-muted-foreground mb-2">Top Contributors</p>
                      {analytics.participation.slice(0, 3).map((p, i) => (
                        <div key={p.user_id} className="flex items-center justify-between text-sm py-1">
                          <span className="truncate">{i + 1}. {p.name}</span>
                          <span className="text-muted-foreground">{p.message_count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}
