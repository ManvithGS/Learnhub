import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { ScrollArea } from '../components/ui/scroll-area';
import { Separator } from '../components/ui/separator';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../components/ui/alert-dialog';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Pin,
  ThumbsUp,
  Reply,
  MoreVertical,
  Edit,
  Trash2,
  Send,
  Users,
  Clock
} from 'lucide-react';
import Layout from '../components/Layout';
import { formatDate, generateAvatar } from '../lib/utils';

const API_URL = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MessageComponent = ({ message, depth = 0, topicId, classroomId, user, onReply, onDelete, onUpvote }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const avatar = generateAvatar(message.author_name);
  const isAuthor = user?.id === message.author_id;
  const isTeacher = message.author_role === 'teacher';
  const hasUpvoted = message.upvotes?.includes(user?.id);
  const maxDepth = 3;

  const handleEdit = async () => {
    try {
      await axios.put(`${API_URL}/messages/${message.id}`, { content: editContent });
      message.content = editContent;
      setIsEditing(false);
      toast.success('Message updated');
    } catch (error) {
      toast.error('Failed to update message');
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!replyContent.trim()) return;
    setSubmitting(true);
    try {
      await onReply(replyContent, message.id);
      setReplyContent('');
      setShowReplyForm(false);
    } catch (error) {
      toast.error('Failed to send reply');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${depth > 0 ? 'ml-8 border-l-2 border-border pl-4' : ''}`}
      data-testid={`message-${message.id}`}
    >
      <div className="flex gap-3 py-4">
        <div
          className="w-9 h-9 rounded-[35%] flex items-center justify-center text-white text-sm font-bold shrink-0"
          style={{ backgroundColor: avatar.color }}
        >
          {avatar.initial}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{message.author_name}</span>
            {isTeacher && (
              <Badge className="text-[10px] px-1.5 py-0 badge-teacher">Teacher</Badge>
            )}
            <span className="text-xs text-muted-foreground">{formatDate(message.created_at)}</span>
            {message.updated_at !== message.created_at && (
              <span className="text-xs text-muted-foreground">(edited)</span>
            )}
          </div>
          {isEditing ? (
            <div className="mt-2 space-y-2">
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="min-h-[80px] resize-none"
                data-testid="edit-message-input"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleEdit} data-testid="save-edit-btn">
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
          )}
          <div className="flex items-center gap-4 mt-3">
            <Button
              variant="ghost"
              size="sm"
              className={`h-7 px-2 gap-1.5 ${hasUpvoted ? 'text-primary' : 'text-muted-foreground'}`}
              onClick={() => onUpvote(message.id)}
              data-testid={`upvote-${message.id}`}
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${hasUpvoted ? 'fill-current' : ''}`} />
              <span className="text-xs">{message.upvote_count}</span>
            </Button>
            {depth < maxDepth && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 gap-1.5 text-muted-foreground"
                onClick={() => setShowReplyForm(!showReplyForm)}
                data-testid={`reply-btn-${message.id}`}
              >
                <Reply className="w-3.5 h-3.5" />
                <span className="text-xs">Reply</span>
              </Button>
            )}
            {(isAuthor || user?.role === 'teacher') && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                    <MoreVertical className="w-3.5 h-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isAuthor && (
                    <DropdownMenuItem onClick={() => setIsEditing(true)} data-testid={`edit-msg-${message.id}`}>
                      <Edit className="w-4 h-4 mr-2" />
                      Edit
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => onDelete(message.id)}
                    data-testid={`delete-msg-${message.id}`}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <AnimatePresence>
            {showReplyForm && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleReply}
                className="mt-3 flex gap-2"
              >
                <Textarea
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  placeholder="Write a reply..."
                  className="min-h-[60px] resize-none flex-1"
                  data-testid={`reply-input-${message.id}`}
                />
                <Button type="submit" size="icon" disabled={!replyContent.trim() || submitting} data-testid={`send-reply-${message.id}`}>
                  <Send className="w-4 h-4" />
                </Button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
      {/* Nested replies */}
      {message.replies?.length > 0 && (
        <div className="space-y-0">
          {message.replies.map((reply) => (
            <MessageComponent
              key={reply.id}
              message={reply}
              depth={depth + 1}
              topicId={topicId}
              classroomId={classroomId}
              user={user}
              onReply={onReply}
              onDelete={onDelete}
              onUpvote={onUpvote}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
};

export default function Topic() {
  const { classroomId, topicId } = useParams();
  const { user } = useAuth();
  const { socket, joinClassroom, leaveClassroom, startTyping, stopTyping } = useSocket();

  const [topic, setTopic] = useState(null);
  const [messages, setMessages] = useState([]);
  const [classroom, setClassroom] = useState(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const fetchData = useCallback(async () => {
    try {
      const [topicRes, messagesRes, classroomRes] = await Promise.all([
        axios.get(`${API_URL}/classrooms/${classroomId}/topics/${topicId}`),
        axios.get(`${API_URL}/topics/${topicId}/messages`),
        axios.get(`${API_URL}/classrooms/${classroomId}`)
      ]);
      setTopic(topicRes.data);
      setMessages(messagesRes.data);
      setClassroom(classroomRes.data);
    } catch (error) {
      toast.error('Failed to load discussion');
    } finally {
      setLoading(false);
    }
  }, [classroomId, topicId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (classroomId) {
      joinClassroom(classroomId);
      return () => leaveClassroom(classroomId);
    }
  }, [classroomId, joinClassroom, leaveClassroom]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (data) => {
      if (data.topic_id === topicId) {
        const newMsg = data.message;
        setMessages((prev) => {
          if (newMsg.parent_id) {
            // Add as nested reply
            const addReply = (msgs) => {
              return msgs.map((m) => {
                if (m.id === newMsg.parent_id) {
                  return { ...m, replies: [...(m.replies || []), { ...newMsg, replies: [] }] };
                }
                if (m.replies?.length) {
                  return { ...m, replies: addReply(m.replies) };
                }
                return m;
              });
            };
            return addReply(prev);
          }
          return [...prev, { ...newMsg, replies: [] }];
        });
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    };

    const handleTypingUpdate = (data) => {
      if (data.topic_id === topicId) {
        setTypingUsers(data.typing_users.filter((name) => name !== user?.name));
      }
    };

    const handleUpvoteUpdate = (data) => {
      const updateUpvotes = (msgs) => {
        return msgs.map((m) => {
          if (m.id === data.message_id) {
            return { ...m, upvotes: data.upvotes, upvote_count: data.upvote_count };
          }
          if (m.replies?.length) {
            return { ...m, replies: updateUpvotes(m.replies) };
          }
          return m;
        });
      };
      setMessages(updateUpvotes);
    };

    const handleUserJoined = (data) => {
      setOnlineUsers(data.online_users || []);
    };

    const handleUserLeft = (data) => {
      setOnlineUsers((prev) => prev.filter((u) => u.name !== data.user_name));
    };

    socket.on('new_message', handleNewMessage);
    socket.on('typing_update', handleTypingUpdate);
    socket.on('upvote_update', handleUpvoteUpdate);
    socket.on('user_joined', handleUserJoined);
    socket.on('user_left', handleUserLeft);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('typing_update', handleTypingUpdate);
      socket.off('upvote_update', handleUpvoteUpdate);
      socket.off('user_joined', handleUserJoined);
      socket.off('user_left', handleUserLeft);
    };
  }, [socket, topicId, user?.name]);

  const handleTyping = () => {
    startTyping(classroomId, topicId);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      stopTyping(classroomId, topicId);
    }, 2000);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    setSending(true);
    stopTyping(classroomId, topicId);
    try {
      await axios.post(`${API_URL}/topics/${topicId}/messages`, { content: newMessage });
      setNewMessage('');
    } catch (error) {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleReply = async (content, parentId) => {
    await axios.post(`${API_URL}/topics/${topicId}/messages`, {
      content,
      parent_id: parentId
    });
  };

  const handleUpvote = async (messageId) => {
    try {
      await axios.post(`${API_URL}/messages/${messageId}/upvote`);
    } catch (error) {
      toast.error('Failed to upvote');
    }
  };

  const handleDeleteMessage = async () => {
    if (!messageToDelete) return;
    try {
      await axios.delete(`${API_URL}/messages/${messageToDelete}`);
      const removeMessage = (msgs) => {
        return msgs.filter((m) => {
          if (m.id === messageToDelete) return false;
          if (m.replies?.length) {
            m.replies = removeMessage(m.replies);
          }
          return true;
        });
      };
      setMessages(removeMessage);
      toast.success('Message deleted');
    } catch (error) {
      toast.error('Failed to delete message');
    } finally {
      setDeleteDialogOpen(false);
      setMessageToDelete(null);
    }
  };

  const handlePinTopic = async () => {
    try {
      const response = await axios.put(`${API_URL}/classrooms/${classroomId}/topics/${topicId}/pin`);
      setTopic((prev) => ({ ...prev, is_pinned: response.data.is_pinned }));
      toast.success(response.data.is_pinned ? 'Topic pinned' : 'Topic unpinned');
    } catch (error) {
      toast.error('Failed to pin topic');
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
  const topicAvatar = topic ? generateAvatar(topic.author_name) : null;

  return (
    <Layout>
      <div className="h-[calc(100vh-80px)] flex" data-testid="topic-page">
        {/* Main Content */}
        <div className="flex-1 flex flex-col">
          {/* Topic Header */}
          <div className="border-b border-border p-4 bg-card/50">
            <Link
              to={`/classroom/${classroomId}`}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
              data-testid="back-to-classroom"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to {classroom?.name}
            </Link>
            <div className="flex items-start justify-between">
              <div className="flex gap-3">
                <div
                  className="w-10 h-10 rounded-[35%] flex items-center justify-center text-white text-sm font-bold shrink-0"
                  style={{ backgroundColor: topicAvatar?.color }}
                >
                  {topicAvatar?.initial}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    {topic?.is_pinned && <Pin className="w-4 h-4 text-primary" />}
                    <h1 className="text-xl font-bold font-heading">{topic?.title}</h1>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{topic?.author_name}</span>
                    {topic?.author_role === 'teacher' && (
                      <Badge className="text-[10px] px-1.5 py-0 badge-teacher">Teacher</Badge>
                    )}
                    <span>•</span>
                    <Clock className="w-3 h-3" />
                    <span>{topic && formatDate(topic.created_at)}</span>
                  </div>
                </div>
              </div>
              {isTeacher && (
                <Button
                  variant={topic?.is_pinned ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={handlePinTopic}
                  className="gap-2"
                  data-testid="pin-topic-btn"
                >
                  <Pin className="w-4 h-4" />
                  {topic?.is_pinned ? 'Unpin' : 'Pin'}
                </Button>
              )}
            </div>
            {topic?.content && (
              <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap pl-13">
                {topic.content}
              </p>
            )}
          </div>

          {/* Messages */}
          <ScrollArea className="flex-1 px-4">
            <div className="max-w-3xl mx-auto py-4">
              {messages.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  No replies yet. Be the first to respond!
                </div>
              ) : (
                messages.map((message) => (
                  <MessageComponent
                    key={message.id}
                    message={message}
                    topicId={topicId}
                    classroomId={classroomId}
                    user={user}
                    onReply={handleReply}
                    onDelete={(id) => {
                      setMessageToDelete(id);
                      setDeleteDialogOpen(true);
                    }}
                    onUpvote={handleUpvote}
                  />
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Typing Indicator */}
          <AnimatePresence>
            {typingUsers.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="px-4 py-2 text-sm text-muted-foreground flex items-center gap-2"
              >
                <div className="typing-indicator">
                  <span />
                  <span />
                  <span />
                </div>
                <span>
                  {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Message Input */}
          <div className="border-t border-border p-4 bg-card/50">
            <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto flex gap-3">
              <Textarea
                value={newMessage}
                onChange={(e) => {
                  setNewMessage(e.target.value);
                  handleTyping();
                }}
                placeholder="Write a message..."
                className="min-h-[60px] resize-none flex-1"
                data-testid="new-message-input"
              />
              <Button
                type="submit"
                size="icon"
                className="h-[60px] w-[60px]"
                disabled={!newMessage.trim() || sending}
                data-testid="send-message-btn"
              >
                <Send className="w-5 h-5" />
              </Button>
            </form>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="w-64 border-l border-border bg-card/50 p-4 hidden lg:block">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" />
            Online ({onlineUsers.length})
          </h3>
          <div className="space-y-2">
            {onlineUsers.map((u) => (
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
          </div>
          <Separator className="my-4" />
          <div className="text-sm text-muted-foreground space-y-2">
            <div className="flex justify-between">
              <span>Replies</span>
              <span className="font-medium text-foreground">{topic?.reply_count}</span>
            </div>
            <div className="flex justify-between">
              <span>Upvotes</span>
              <span className="font-medium text-foreground">{topic?.upvote_count}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Message</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this message? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteMessage} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
