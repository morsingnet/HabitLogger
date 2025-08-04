import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
import { Users, Calendar, Crown, Mail } from 'lucide-react';
import { format } from 'date-fns';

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

export default function AdminPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [sortBy, setSortBy] = useState<'name' | 'created' | 'members'>('created');

  // Fetch all pods (admin only)
  const { data: allPods = [], isLoading: podsLoading, error } = useQuery<AdminPod[]>({
    queryKey: ['/api/admin/pods'],
    enabled: isAuthenticated,
  });

  // Check if current user is admin
  const isAdmin = user?.isAdmin || false;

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

  if (!isAdmin) {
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
                Manage all pods and users in the system
              </p>
            </div>
            <Button onClick={() => window.location.href = '/'} variant="outline">
              Back to App
            </Button>
          </div>
        </div>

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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPods.map((pod) => (
                    <TableRow key={pod.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {pod.name}
                          {pod.owner.isAdmin && (
                            <Badge variant="secondary" className="text-xs">
                              <Crown className="h-3 w-3 mr-1" />
                              Admin Owner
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
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}