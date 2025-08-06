import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Users, Calendar, Crown, Mail, UserPlus, Trash2, AlertTriangle, ChevronDown, ChevronRight, X, Edit2 } from 'lucide-react';
import { format } from 'date-fns';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';

interface AdminPod {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    profileImageUrl: string;
    isAdmin: boolean;
    createdAt: string;
    updatedAt: string;
  };
  memberCount: number;
}

interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  profileImageUrl: string;
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PodMember {
  id: string;
  podId: string;
  userId: string;
  displayName: string;
  joinedAt: string;
  user: AdminUser;
}

// Component for displaying pod members in expanded row
function PodMembersRow({ 
  pod, 
  canModify, 
  allUsers, 
  onRemoveMember, 
  onAddMember 
}: {
  pod: AdminPod;
  canModify: boolean;
  allUsers: AdminUser[];
  onRemoveMember: (podId: string, memberId: string, memberName: string) => void;
  onAddMember: (podId: string, userIdToAdd: string, displayName: string) => void;
}) {
  const [newMemberUserId, setNewMemberUserId] = useState('');
  const [newMemberDisplayName, setNewMemberDisplayName] = useState('');
  
  // Fetch members for this pod
  const { data: members = [], isLoading } = useQuery<PodMember[]>({
    queryKey: [`/api/admin/pods/${pod.id}/members`],
    queryFn: async () => {
      const response = await fetch(`/api/admin/pods/${pod.id}/members`, {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Failed to fetch pod members');
      }
      return response.json();
    },
    enabled: canModify === true,
    staleTime: 0,
  });



  const handleAddMember = () => {
    if (newMemberUserId && newMemberDisplayName.trim()) {
      onAddMember(pod.id, newMemberUserId, newMemberDisplayName.trim());
      setNewMemberUserId('');
      setNewMemberDisplayName('');
    }
  };

  // Get available users (not already in this pod)
  const availableUsers = allUsers.filter(user => 
    !members?.some((member: any) => member.userId === user.id)
  );

  return (
    <TableRow className="bg-muted/20">
      <TableCell colSpan={6} className="p-4">
        <div className="space-y-4">
          <h4 className="font-semibold text-sm">Pod Members ({members?.length || 0}/5)</h4>
          
          {isLoading ? (
            <div className="text-sm text-gray-500">Loading members...</div>
          ) : (
            <div className="space-y-2">
              {members?.map((member: any) => (
                <div key={member.id} className="flex items-center justify-between p-2 bg-white dark:bg-gray-800 rounded border">
                  <div className="flex items-center gap-3">
                    {member.user?.profileImageUrl ? (
                      <img
                        src={member.user.profileImageUrl}
                        alt={`${member.user.firstName} ${member.user.lastName}`}
                        className="h-8 w-8 rounded-full"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-gray-300 dark:bg-gray-600" />
                    )}
                    <div>
                      <div className="font-medium text-sm">{member.displayName}</div>
                      <div className="text-xs text-gray-500">{member.user?.email || 'No email'}</div>
                    </div>
                    {member.user?.isAdmin && (
                      <Badge variant="secondary" className="text-xs">Admin</Badge>
                    )}
                  </div>
                  
                  {canModify && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRemoveMember(pod.id, member.id, member.displayName)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
          
          {canModify && (members?.length || 0) < 5 && availableUsers.length > 0 && (
            <div className="border-t pt-4">
              <h5 className="font-medium text-sm mb-2">Add New Member</h5>
              <div className="flex gap-2">
                <Select value={newMemberUserId} onValueChange={setNewMemberUserId}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Select user" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableUsers.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.firstName} {user.lastName} ({user.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <Input
                  placeholder="Display name"
                  value={newMemberDisplayName}
                  onChange={(e) => setNewMemberDisplayName(e.target.value)}
                  className="flex-1"
                />
                
                <Button 
                  onClick={handleAddMember}
                  disabled={!newMemberUserId || !newMemberDisplayName.trim()}
                  size="sm"
                >
                  <UserPlus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function AdminPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [sortBy, setSortBy] = useState<'name' | 'created' | 'members'>('created');
  const [selectedPodForAssignment, setSelectedPodForAssignment] = useState<string>('');
  const [selectedUser, setSelectedUser] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [podToDelete, setPodToDelete] = useState<string>('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [expandedPods, setExpandedPods] = useState<Set<string>>(new Set());
  const [memberToRemove, setMemberToRemove] = useState<{ podId: string; memberId: string; memberName: string } | null>(null);
  const [isRemoveMemberDialogOpen, setIsRemoveMemberDialogOpen] = useState(false);
  const [isCreateUserDialogOpen, setIsCreateUserDialogOpen] = useState(false);
  const [newUserData, setNewUserData] = useState({
    email: '',
    firstName: '',
    lastName: '',
    displayName: ''
  });
  const [editingPod, setEditingPod] = useState<{ id: string; name: string } | null>(null);
  const [isEditPodDialogOpen, setIsEditPodDialogOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Check if current user is admin
  const isCurrentUserAdmin = user?.isAdmin || false;

  // Fetch all pods (admin only)
  const { data: allPods = [], isLoading: podsLoading, error } = useQuery<AdminPod[]>({
    queryKey: ['/api/admin/pods'],
    enabled: isAuthenticated,
  });

  // Fetch all users (admin only)
  const { data: allUsers = [], isLoading: usersLoading } = useQuery<AdminUser[]>({
    queryKey: ['/api/admin/users'],
    enabled: isAuthenticated,
  });

  // Create new user mutation
  const createUserMutation = useMutation({
    mutationFn: async (userData: { email: string; firstName: string; lastName: string; displayName: string }) => {
      const response = await apiRequest('POST', '/api/admin/users', userData);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pods'] });
      toast({
        title: "Success",
        description: "New user created successfully",
      });
      setIsCreateUserDialogOpen(false);
      setNewUserData({ email: '', firstName: '', lastName: '', displayName: '' });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create user",
        variant: "destructive",
      });
    },
  });

  // Update pod name mutation
  const updatePodNameMutation = useMutation({
    mutationFn: async ({ podId, name }: { podId: string; name: string }) => {
      const response = await apiRequest('PATCH', `/api/admin/pods/${podId}`, { name });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pods'] });
      toast({
        title: "Success",
        description: "Pod name updated successfully",
      });
      setIsEditPodDialogOpen(false);
      setEditingPod(null);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update pod name",
        variant: "destructive",
      });
    },
  });

  // Add user to pod mutation
  const addUserToPodMutation = useMutation({
    mutationFn: async ({ podId, userIdToAdd, displayName }: { podId: string; userIdToAdd: string; displayName: string }) => {
      const response = await apiRequest('POST', `/api/admin/pods/${podId}/members`, {
        userIdToAdd,
        displayName,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pods'] });
      toast({
        title: "Success",
        description: "User added to pod successfully",
      });
      setIsAssignDialogOpen(false);
      setSelectedPodForAssignment('');
      setSelectedUser('');
      setDisplayName('');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add user to pod",
        variant: "destructive",
      });
    },
  });

  // Remove user from pod mutation
  const removeUserFromPodMutation = useMutation({
    mutationFn: async ({ podId, memberId }: { podId: string; memberId: string }) => {
      const response = await apiRequest('DELETE', `/api/admin/pods/${podId}/members/${memberId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pods'] });
      toast({
        title: "Success",
        description: "User removed from pod successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error", 
        description: error.message || "Failed to remove user from pod",
        variant: "destructive",
      });
    },
  });

  const handleAddUserToPod = () => {
    if (!selectedPodForAssignment || !selectedUser || !displayName.trim()) {
      toast({
        title: "Error",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    addUserToPodMutation.mutate({
      podId: selectedPodForAssignment,
      userIdToAdd: selectedUser,
      displayName: displayName.trim(),
    });
  };

  // Delete pod mutation
  const deletePodMutation = useMutation({
    mutationFn: async (podId: string) => {
      const response = await apiRequest('DELETE', `/api/admin/pods/${podId}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/pods'] });
      toast({
        title: "Success",
        description: "Pod deleted successfully",
      });
      setIsDeleteDialogOpen(false);
      setPodToDelete('');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete pod",
        variant: "destructive",
      });
    },
  });

  const handleDeletePod = (podId: string, podName: string) => {
    setPodToDelete(podId);
    setIsDeleteDialogOpen(true);
  };

  // Check if user can modify a specific pod (admin or pod owner)
  const canUserModifyPod = (pod: any) => {
    return isCurrentUserAdmin || (user && pod.owner.id === user.id);
  };

  // Toggle pod expansion
  const togglePodExpansion = (podId: string) => {
    const newExpanded = new Set(expandedPods);
    if (newExpanded.has(podId)) {
      newExpanded.delete(podId);
    } else {
      newExpanded.add(podId);
    }
    setExpandedPods(newExpanded);
  };

  // Handle remove member
  const handleRemoveMember = (podId: string, memberId: string, memberName: string) => {
    setMemberToRemove({ podId, memberId, memberName });
    setIsRemoveMemberDialogOpen(true);
  };

  const confirmRemoveMember = () => {
    if (memberToRemove) {
      removeUserFromPodMutation.mutate({
        podId: memberToRemove.podId,
        memberId: memberToRemove.memberId,
      });
      setIsRemoveMemberDialogOpen(false);
      setMemberToRemove(null);
    }
  };

  const confirmDeletePod = () => {
    if (podToDelete) {
      deletePodMutation.mutate(podToDelete);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <Card className="w-96">
          <CardHeader>
            <CardTitle>Authentication Required</CardTitle>
            <CardDescription>Please log in to access the admin panel.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.href = '/api/login'} className="w-full">
              Log In
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!isCurrentUserAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <Card className="w-96">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-yellow-500" />
              Admin Access Required
            </CardTitle>
            <CardDescription>
              You need administrator privileges to access this page.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.href = '/'} className="w-full">
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <Card className="w-96">
          <CardHeader>
            <CardTitle className="text-red-600">Error</CardTitle>
            <CardDescription>Failed to load admin data.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => window.location.reload()} className="w-full">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Sort pods based on selected criteria
  const sortedPods = [...allPods].sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'created':
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case 'members':
        return b.memberCount - a.memberCount;
      default:
        return 0;
    }
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Crown className="h-8 w-8 text-yellow-500" />
                Admin Dashboard
              </h1>
              <p className="text-gray-600 dark:text-gray-400 mt-2">
                Manage all pods and user assignments in the system
              </p>
            </div>
            <div className="flex gap-2">
              <Dialog open={isCreateUserDialogOpen} onOpenChange={setIsCreateUserDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <UserPlus className="h-4 w-4 mr-2" />
                    Create New User
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create New User</DialogTitle>
                    <DialogDescription>
                      Create a new user account with complete profile information.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-user-email">Email Address</Label>
                      <Input
                        id="new-user-email"
                        type="email"
                        value={newUserData.email}
                        onChange={(e) => setNewUserData(prev => ({ ...prev, email: e.target.value }))}
                        placeholder="user@example.com"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="new-user-first-name">First Name</Label>
                      <Input
                        id="new-user-first-name"
                        value={newUserData.firstName}
                        onChange={(e) => setNewUserData(prev => ({ ...prev, firstName: e.target.value }))}
                        placeholder="John"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="new-user-last-name">Last Name</Label>
                      <Input
                        id="new-user-last-name"
                        value={newUserData.lastName}
                        onChange={(e) => setNewUserData(prev => ({ ...prev, lastName: e.target.value }))}
                        placeholder="Doe"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="new-user-display-name">Display Name</Label>
                      <Input
                        id="new-user-display-name"
                        value={newUserData.displayName}
                        onChange={(e) => setNewUserData(prev => ({ ...prev, displayName: e.target.value }))}
                        placeholder="John D."
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setIsCreateUserDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={() => {
                        if (newUserData.email && newUserData.firstName && newUserData.lastName && newUserData.displayName) {
                          createUserMutation.mutate(newUserData);
                        }
                      }}
                      disabled={!newUserData.email || !newUserData.firstName || !newUserData.lastName || !newUserData.displayName || createUserMutation.isPending}
                    >
                      {createUserMutation.isPending ? 'Creating...' : 'Create User'}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              
              <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <UserPlus className="h-4 w-4 mr-2" />
                    Assign User to Pod
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Assign User to Pod</DialogTitle>
                    <DialogDescription>
                      Add a user to a pod. Users can be members of multiple pods.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="pod-select">Select Pod</Label>
                      <Select value={selectedPodForAssignment} onValueChange={setSelectedPodForAssignment}>
                        <SelectTrigger id="pod-select">
                          <SelectValue placeholder="Choose a pod" />
                        </SelectTrigger>
                        <SelectContent>
                          {allPods.map(pod => (
                            <SelectItem key={pod.id} value={pod.id}>
                              {pod.name} ({pod.memberCount}/5 members)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="user-select">Select User</Label>
                      <Select value={selectedUser} onValueChange={(value) => {
                        setSelectedUser(value);
                        const user = allUsers.find(u => u.id === value);
                        if (user && !displayName) {
                          setDisplayName(user.firstName || user.email || 'User');
                        }
                      }}>
                        <SelectTrigger id="user-select">
                          <SelectValue placeholder="Choose a user" />
                        </SelectTrigger>
                        <SelectContent>
                          {allUsers.map(user => (
                            <SelectItem key={user.id} value={user.id}>
                              {user.firstName ? `${user.firstName} ${user.lastName || ''}` : user.email}
                              {user.isAdmin && <Badge variant="secondary" className="ml-2">Admin</Badge>}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="display-name">Display Name in Pod</Label>
                      <Input
                        id="display-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="How they'll appear in this pod"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={handleAddUserToPod}
                      disabled={addUserToPodMutation.isPending}
                    >
                      {addUserToPodMutation.isPending ? 'Adding...' : 'Add to Pod'}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Button onClick={() => window.location.href = '/'} variant="outline">
                Back to App
              </Button>
            </div>
          </div>
        </div>

        {/* Delete Pod Confirmation Dialog */}
        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-red-500" />
                Delete Pod
              </DialogTitle>
              <DialogDescription asChild>
                <div>
                  Are you sure you want to delete this pod? This action cannot be undone and will permanently delete:
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    <li>All pod members and their assignments</li>
                    <li>All habits created by pod members</li>
                    <li>All habit completion data</li>
                    <li>All daily and weekly notes</li>
                    <li>All quarterly and yearly goals</li>
                  </ul>
                </div>
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <Button 
                variant="destructive"
                onClick={confirmDeletePod}
                disabled={deletePodMutation.isPending}
              >
                {deletePodMutation.isPending ? 'Deleting...' : 'Delete Pod'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Pods</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{allPods.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Members</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {allPods.reduce((sum, pod) => sum + pod.memberCount, 0)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Pods Today</CardTitle>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {allPods.filter(pod => 
                  new Date(pod.updatedAt).toDateString() === new Date().toDateString()
                ).length}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Pods Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>All Pods</CardTitle>
                <CardDescription>
                  Complete list of all pods and their details
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant={sortBy === 'created' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('created')}
                >
                  Sort by Date
                </Button>
                <Button
                  variant={sortBy === 'name' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('name')}
                >
                  Sort by Name
                </Button>
                <Button
                  variant={sortBy === 'members' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('members')}
                >
                  Sort by Members
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {podsLoading ? (
              <div className="text-center py-8">Loading pods...</div>
            ) : sortedPods.length === 0 ? (
              <div className="text-center py-8 text-gray-500">No pods found</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pod Name</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Members</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Last Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPods.map((pod) => [
                    <TableRow key={`${pod.id}-main`} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => togglePodExpansion(pod.id)}
                            className="p-0 h-auto hover:bg-transparent"
                          >
                            {expandedPods.has(pod.id) ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </Button>
                          <span className="flex-1">{pod.name}</span>
                          {canUserModifyPod(pod) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingPod({ id: pod.id, name: pod.name });
                                setIsEditPodDialogOpen(true);
                              }}
                              className="p-1 h-auto hover:bg-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                            >
                              <Edit2 className="h-3 w-3" />
                            </Button>
                          )}
                          {pod.owner.isAdmin && (
                            <Badge variant="secondary" className="text-xs">
                              <Crown className="h-3 w-3 mr-1" />
                              Admin Owner
                            </Badge>
                          )}
                          {!pod.owner.isAdmin && (
                            <Badge variant="outline" className="text-xs">
                              Owner
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                    
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {pod.owner.profileImageUrl ? (
                          <img
                            src={pod.owner.profileImageUrl}
                            alt={`${pod.owner.firstName} ${pod.owner.lastName}`}
                            className="h-6 w-6 rounded-full"
                          />
                        ) : (
                          <div className="h-6 w-6 rounded-full bg-gray-300 dark:bg-gray-600" />
                        )}
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {pod.owner.firstName} {pod.owner.lastName}
                          </span>
                          <span className="text-xs text-gray-500 flex items-center gap-1">
                            <Mail className="h-3 w-3" />
                            {pod.owner.email}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    
                    <TableCell>
                      <Badge variant="outline">{pod.memberCount} members</Badge>
                    </TableCell>
                    
                    <TableCell className="text-sm text-gray-500">
                      {format(new Date(pod.createdAt), 'MMM dd, yyyy')}
                    </TableCell>
                    
                    <TableCell className="text-sm text-gray-500">
                      {format(new Date(pod.updatedAt), 'MMM dd, yyyy')}
                    </TableCell>
                    
                    <TableCell className="text-right">
                      {canUserModifyPod(pod) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeletePod(pod.id, pod.name)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      ) : (
                        <span className="text-xs text-gray-400">No access</span>
                      )}
                    </TableCell>
                  </TableRow>,
                  
                  /* Expanded pod members row */
                  expandedPods.has(pod.id) && (
                    <PodMembersRow 
                      key={`${pod.id}-members`}
                      pod={pod} 
                      canModify={canUserModifyPod(pod) || false}
                      allUsers={allUsers}
                      onRemoveMember={handleRemoveMember}
                      onAddMember={(podId, userIdToAdd, displayName) => {
                        setSelectedPodForAssignment(podId);
                        setSelectedUser(userIdToAdd);
                        setDisplayName(displayName);
                        addUserToPodMutation.mutate({ podId, userIdToAdd, displayName });
                      }}
                    />
                  )
                ].filter(Boolean).flat())}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Edit Pod Name Dialog */}
        <Dialog open={isEditPodDialogOpen} onOpenChange={setIsEditPodDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Pod Name</DialogTitle>
              <DialogDescription>
                Change the name of this pod. All members will see the updated name.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pod-name">Pod Name</Label>
                <Input
                  id="pod-name"
                  value={editingPod?.name || ''}
                  onChange={(e) => setEditingPod(prev => prev ? { ...prev, name: e.target.value } : null)}
                  placeholder="Enter pod name"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsEditPodDialogOpen(false)}>
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  if (editingPod && editingPod.name.trim()) {
                    updatePodNameMutation.mutate({
                      podId: editingPod.id,
                      name: editingPod.name.trim()
                    });
                  }
                }}
                disabled={!editingPod?.name?.trim() || updatePodNameMutation.isPending}
              >
                {updatePodNameMutation.isPending ? 'Updating...' : 'Update Name'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Assign User Dialog */}
        <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign User to Pod</DialogTitle>
              <DialogDescription>
                Add a user to a pod. Each pod can have up to 5 members.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pod-select">Select Pod</Label>
                <Select value={selectedPodForAssignment} onValueChange={setSelectedPodForAssignment}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a pod" />
                  </SelectTrigger>
                  <SelectContent>
                    {allPods
                      .filter(pod => canUserModifyPod(pod) && pod.memberCount < 5)
                      .map((pod) => (
                        <SelectItem key={pod.id} value={pod.id}>
                          {pod.name} ({pod.memberCount}/5 members)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="user-select">Select User</Label>
                <Select value={selectedUser} onValueChange={setSelectedUser}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a user" />
                  </SelectTrigger>
                  <SelectContent>
                    {allUsers.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.firstName} {user.lastName} ({user.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="display-name">Display Name</Label>
                <Input
                  id="display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter display name for this pod"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsAssignDialogOpen(false)}>
                Cancel
              </Button>
              <Button 
                onClick={() => {
                  if (selectedPodForAssignment && selectedUser && displayName.trim()) {
                    addUserToPodMutation.mutate({
                      podId: selectedPodForAssignment,
                      userIdToAdd: selectedUser,
                      displayName: displayName.trim(),
                    });
                  }
                }}
                disabled={!selectedPodForAssignment || !selectedUser || !displayName.trim() || addUserToPodMutation.isPending}
              >
                {addUserToPodMutation.isPending ? 'Adding...' : 'Add User'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Pod Confirmation Dialog */}
        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-red-500" />
                Delete Pod
              </DialogTitle>
              <DialogDescription>
                This action cannot be undone. This will permanently delete the pod and all its data including:
                <ul className="list-disc ml-6 mt-2">
                  <li>All pod members and their associations</li>
                  <li>All habits and habit completions</li>
                  <li>All daily notes and quarterly goals</li>
                  <li>All attendance records</li>
                </ul>
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <Button 
                variant="destructive"
                onClick={() => {
                  if (podToDelete) {
                    deletePodMutation.mutate(podToDelete);
                  }
                }}
                disabled={deletePodMutation.isPending}
              >
                {deletePodMutation.isPending ? 'Deleting...' : 'Delete Pod'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Remove Member Confirmation Dialog */}
        <Dialog open={isRemoveMemberDialogOpen} onOpenChange={setIsRemoveMemberDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                Remove Member
              </DialogTitle>
              <DialogDescription>
                Are you sure you want to remove "{memberToRemove?.memberName}" from this pod? 
                This will remove their access to the pod and all associated data.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsRemoveMemberDialogOpen(false)}>
                Cancel
              </Button>
              <Button 
                variant="destructive"
                onClick={confirmRemoveMember}
                disabled={removeUserFromPodMutation.isPending}
              >
                {removeUserFromPodMutation.isPending ? 'Removing...' : 'Remove Member'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}