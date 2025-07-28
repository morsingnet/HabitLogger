import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Check, Target, Calendar, BarChart3 } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-cyan-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
                <Check className="text-white w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900">HabitFlow</h1>
            </div>
            
            <Button 
              onClick={() => window.location.href = '/api/login'}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-6 py-2"
            >
              Sign In
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-6xl mx-auto px-4 py-16">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-6xl font-bold text-slate-900 mb-6">
            Build Better
            <span className="text-indigo-600"> Habits</span>
          </h2>
          <p className="text-xl text-slate-600 mb-8 max-w-3xl mx-auto">
            Track your daily habits, take notes, and export your progress to ChatGPT for personalized insights. 
            Simple, effective habit tracking that grows with you.
          </p>
          
          <Button 
            onClick={() => window.location.href = '/api/login'}
            size="lg"
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-8 py-4 text-lg"
          >
            Start Building Habits
          </Button>
        </div>

        {/* Features */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-16">
          <Card className="text-center">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Target className="text-indigo-600 w-6 h-6" />
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">5 Daily Habits</h3>
              <p className="text-sm text-slate-600">
                Focus on what matters with 5 customizable daily habits
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-emerald-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Calendar className="text-emerald-600 w-6 h-6" />
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">Weekly View</h3>
              <p className="text-sm text-slate-600">
                See your progress in a clear weekly format
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <Check className="text-blue-600 w-6 h-6" />
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">Daily Notes</h3>
              <p className="text-sm text-slate-600">
                Reflect on your day with personal notes
              </p>
            </CardContent>
          </Card>

          <Card className="text-center">
            <CardContent className="p-6">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mx-auto mb-4">
                <BarChart3 className="text-purple-600 w-6 h-6" />
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">AI Insights</h3>
              <p className="text-sm text-slate-600">
                Export to ChatGPT for personalized habit analysis
              </p>
            </CardContent>
          </Card>
        </div>

        {/* CTA Section */}
        <div className="text-center">
          <Card className="max-w-2xl mx-auto">
            <CardContent className="p-8">
              <h3 className="text-2xl font-bold text-slate-900 mb-4">
                Ready to Transform Your Daily Routine?
              </h3>
              <p className="text-slate-600 mb-6">
                Join thousands of people building better habits with HabitFlow. 
                Start your journey today.
              </p>
              
              <Button 
                onClick={() => window.location.href = '/api/login'}
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-8 py-4"
              >
                Get Started Free
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}