import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const { user, token } = useAuth();

  useEffect(() => {
    if (token && user) {
      const newSocket = io(process.env.REACT_APP_BACKEND_URL, {
        transports: ['websocket', 'polling'],
        auth: { token }
      });

      newSocket.on('connect', () => {
        console.log('Socket connected');
        setIsConnected(true);
      });

      newSocket.on('disconnect', () => {
        console.log('Socket disconnected');
        setIsConnected(false);
      });

      newSocket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [token, user]);

  const joinClassroom = (classroomId) => {
    if (socket && user) {
      socket.emit('join_classroom', {
        classroom_id: classroomId,
        user_id: user.id,
        user_name: user.name,
        user_role: user.role
      });
    }
  };

  const leaveClassroom = (classroomId) => {
    if (socket && user) {
      socket.emit('leave_classroom', {
        classroom_id: classroomId,
        user_id: user.id
      });
    }
  };

  const startTyping = (classroomId, topicId) => {
    if (socket && user) {
      socket.emit('typing_start', {
        classroom_id: classroomId,
        topic_id: topicId,
        user_name: user.name
      });
    }
  };

  const stopTyping = (classroomId, topicId) => {
    if (socket && user) {
      socket.emit('typing_stop', {
        classroom_id: classroomId,
        topic_id: topicId,
        user_name: user.name
      });
    }
  };

  return (
    <SocketContext.Provider value={{
      socket,
      isConnected,
      joinClassroom,
      leaveClassroom,
      startTyping,
      stopTyping
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
