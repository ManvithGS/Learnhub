import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Separator } from '../components/ui/separator';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import {
  User,
  Mail,
  School,
  GraduationCap,
  Calendar,
  BookOpen,
  MessageSquare,
  Save
} from 'lucide-react';
import Layout from '../components/Layout';
import { formatDate, generateAvatar } from '../lib/utils';

const API_URL = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Profile() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState([]);
  const [stats, setStats] = useState({ totalClassrooms: 0, totalTopics: 0, totalMessages: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const classroomsRes = await axios.get(`${API_URL}/classrooms`);
      setClassrooms(classroomsRes.data);
      setStats({
        totalClassrooms: classroomsRes.data.length,
        totalTopics: 0,
        totalMessages: 0
      });
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const avatar = user ? generateAvatar(user.name) : null;

  return (
    <Layout>
      <div className="p-6 md:p-8 lg:p-10 max-w-4xl mx-auto" data-testid="profile-page">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {/* Profile Header */}
          <Card className="mb-8">
            <CardContent className="p-8">
              <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                <div
                  className="w-24 h-24 rounded-[35%] flex items-center justify-center text-white text-3xl font-bold"
                  style={{ backgroundColor: avatar?.color }}
                >
                  {avatar?.initial}
                </div>
                <div className="flex-1 text-center md:text-left">
                  <h1 className="text-3xl font-bold font-heading">{user?.name}</h1>
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 mt-2">
                    <Badge className={user?.role === 'teacher' ? 'badge-teacher' : 'badge-student'}>
                      {user?.role === 'teacher' ? (
                        <School className="w-3 h-3 mr-1" />
                      ) : (
                        <GraduationCap className="w-3 h-3 mr-1" />
                      )}
                      {user?.role?.charAt(0).toUpperCase() + user?.role?.slice(1)}
                    </Badge>
                    <span className="text-muted-foreground text-sm flex items-center gap-1">
                      <Mail className="w-4 h-4" />
                      {user?.email}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-3 flex items-center justify-center md:justify-start gap-1">
                    <Calendar className="w-4 h-4" />
                    Joined {user && formatDate(user.created_at)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <Card>
              <CardContent className="p-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats.totalClassrooms}</p>
                  <p className="text-sm text-muted-foreground">Classrooms</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{classrooms.reduce((sum, c) => sum + (c.topic_count || 0), 0)}</p>
                  <p className="text-sm text-muted-foreground">Discussions</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center">
                  <User className="w-6 h-6 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">
                    {user?.role === 'teacher' ? 'Educator' : 'Learner'}
                  </p>
                  <p className="text-sm text-muted-foreground">Role</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Classrooms List */}
          <Card>
            <CardHeader>
              <CardTitle className="font-heading">Your Classrooms</CardTitle>
              <CardDescription>
                {user?.role === 'teacher' ? 'Classrooms you teach' : 'Classrooms you\'ve joined'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 bg-muted rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : classrooms.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No classrooms yet
                </div>
              ) : (
                <div className="space-y-3">
                  {classrooms.map((classroom) => (
                    <div
                      key={classroom.id}
                      className="flex items-center justify-between p-4 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <School className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <p className="font-medium">{classroom.name}</p>
                          <p className="text-sm text-muted-foreground">{classroom.subject}</p>
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {classroom.member_count} members
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </Layout>
  );
}
