import React, { useState, useRef, useEffect } from "react";
import { supabase } from "@/lib/database";
import PageHeader from "@/components/common/PageHeader";
import { Send, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function ChatbotSaha() {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Bonjour ! Je suis Saha, votre assistante personnelle pour EduGestion. Je peux vous aider à gérer votre école, créer des élèves, envoyer des rappels, générer des rapports et bien plus encore. Comment puis-je vous aider aujourd'hui ? 😊"
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [studentsRes, classesRes, teachersRes, paymentsRes] = await Promise.all([
        supabase.from('students').select('*'),
        supabase.from('classes').select('*'),
        supabase.from('teachers').select('*'),
        supabase.from('payments').select('*')
      ]);

      setStudents(studentsRes.data || []);
      setClasses(classesRes.data || []);
      setTeachers(teachersRes.data || []);
      setPayments(paymentsRes.data || []);
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim().toLowerCase();
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: input.trim() }]);
    setIsLoading(true);

    // Simuler un délai de réflexion
    await new Promise(resolve => setTimeout(resolve, 1000));

    let response = "";

    // Réponses basées sur des mots-clés
    if (userMessage.includes("statistique") || userMessage.includes("résumé") || userMessage.includes("vue d'ensemble")) {
      response = `📊 Voici un résumé de votre école:

👨‍🎓 ${students.length} élèves inscrits
📚 ${classes.length} classes actives
👩‍🏫 ${teachers.length} enseignants
💰 ${payments.length} paiements enregistrés

Voulez-vous plus de détails sur un élément en particulier ?`;
    }
    else if (userMessage.includes("paiement") && (userMessage.includes("retard") || userMessage.includes("pas payé"))) {
      const unpaidStudents = students.filter(student => {
        const studentPayments = payments.filter(p => p.student_id === student.id);
        return studentPayments.length === 0;
      });
      
      response = `💰 ${unpaidStudents.length} élèves n'ont pas encore effectué de paiement.

${unpaidStudents.length > 0 ? 
  `Voici quelques exemples:\n${unpaidStudents.slice(0, 3).map(s => `- ${s.first_name} ${s.last_name}`).join('\n')}` 
  : 'Tous les élèves sont à jour !'}`;
    }
    else if (userMessage.includes("créer") && userMessage.includes("élève")) {
      response = `Pour créer un nouvel élève, rendez-vous dans la section "Élèves" et cliquez sur "Ajouter un élève". Vous pourrez y renseigner:

📝 Nom et prénom
🎂 Date de naissance
📚 Classe
👨‍👩‍👧 Informations des parents
📞 Coordonnées

Voulez-vous que je vous guide davantage ?`;
    }
    else if (userMessage.includes("rappel") || userMessage.includes("rappelle")) {
      response = `✅ J'ai bien noté votre demande de rappel ! 

Pour créer un rappel automatique, vous pouvez:
1. Utiliser la section "Notifications"
2. Configurer des alertes automatiques
3. Envoyer des emails aux parents

Voulez-vous que je vous aide à configurer cela ?`;
      
      // Créer une notification
      try {
        await supabase.from('notifications').insert([{
          title: "Rappel",
          message: input.trim(),
          type: "reminder",
          priority: "high",
          is_read: false,
          created_at: new Date().toISOString()
        }]);
      } catch (error) {
        console.error('Erreur création notification:', error);
      }
    }
    else if (userMessage.includes("classe")) {
      response = `📚 Vous avez actuellement ${classes.length} classes.

${classes.length > 0 ? 
  `Classes disponibles:\n${classes.map(c => `- ${c.name} (${c.capacity || 'Non défini'} places)`).join('\n')}` 
  : 'Aucune classe créée pour le moment.'}

Voulez-vous créer une nouvelle classe ?`;
    }
    else if (userMessage.includes("enseignant")) {
      response = `👩‍🏫 Vous avez ${teachers.length} enseignants dans votre école.

${teachers.length > 0 ? 
  `Quelques enseignants:\n${teachers.slice(0, 3).map(t => `- ${t.first_name} ${t.last_name}`).join('\n')}` 
  : 'Aucun enseignant enregistré.'}`;
    }
    else if (userMessage.includes("aide") || userMessage.includes("help") || userMessage.includes("comment")) {
      response = `Je peux vous aider avec:

📊 Statistiques de l'école
👨‍🎓 Gestion des élèves
💰 Suivi des paiements
👩‍🏫 Gestion des enseignants
📝 Création de rappels
📚 Organisation des classes

Que souhaitez-vous faire ?`;
    }
    else if (userMessage.includes("bonjour") || userMessage.includes("salut") || userMessage.includes("hello")) {
      response = "Bonjour ! 😊 Comment puis-je vous aider aujourd'hui ?";
    }
    else if (userMessage.includes("merci")) {
      response = "De rien ! 😊 N'hésitez pas si vous avez d'autres questions !";
    }
    else {
      response = `Je n'ai pas bien compris votre demande. Je peux vous aider avec:

📊 Les statistiques de l'école
💰 Les paiements
👨‍🎓 La gestion des élèves
📝 La création de rappels

Pouvez-vous reformuler votre question ?`;
    }

    setMessages(prev => [...prev, { role: "assistant", content: response }]);
    setIsLoading(false);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const quickActions = [
    { label: "📊 Voir les statistiques", action: "Montre-moi un résumé des statistiques de l'école" },
    { label: "💰 Paiements en retard", action: "Quels élèves n'ont pas encore payé leurs frais?" },
    { label: "📝 Créer un élève", action: "Je veux créer un nouvel élève" },
    { label: "📧 Envoyer un rappel", action: "Rappelle-moi d'envoyer un email aux parents demain" }
  ];

  return (
    <div className="h-[calc(100vh-8rem)]">
      <PageHeader
        title="Saha - Votre Assistante IA"
        subtitle="Posez vos questions ou demandez-moi d'effectuer des tâches"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100%-80px)]">
        {/* Zone de chat */}
        <Card className="lg:col-span-2 flex flex-col p-6">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto mb-4 space-y-4">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {message.role === "assistant" && (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0">
                    <span className="text-2xl">👩🏽</span>
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                    message.role === "user"
                      ? "bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {message.content}
                  </p>
                </div>
                {message.role === "user" && (
                  <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
                    <span className="text-xl">👤</span>
                  </div>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="flex gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0">
                  <span className="text-2xl">👩🏽</span>
                </div>
                <div className="bg-slate-100 rounded-2xl px-4 py-3">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-500" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="flex gap-2">
            <Textarea
              placeholder="Posez votre question ou demandez-moi d'effectuer une tâche..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              className="min-h-[60px] resize-none"
              disabled={isLoading}
            />
            <Button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
              size="lg"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
            </Button>
          </div>
        </Card>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Avatar */}
          <Card className="p-6 text-center">
            <div className="w-32 h-32 mx-auto mb-4 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-6xl">
              👩🏽
            </div>
            <h3 className="font-semibold text-lg text-slate-800 mb-1">Saha</h3>
            <p className="text-sm text-slate-600">Assistante IA</p>
            <Badge className="mt-3 bg-green-100 text-green-700">
              <Sparkles className="w-3 h-3 mr-1" />
              En ligne
            </Badge>
          </Card>

          {/* Actions rapides */}
          <Card className="p-6">
            <h4 className="font-semibold text-slate-800 mb-4">Actions rapides</h4>
            <div className="space-y-2">
              {quickActions.map((action, index) => (
                <Button
                  key={index}
                  variant="outline"
                  className="w-full justify-start text-left h-auto py-3"
                  onClick={() => {
                    setInput(action.action);
                    setTimeout(handleSend, 100);
                  }}
                  disabled={isLoading}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          </Card>

          {/* Statistiques */}
          <Card className="p-6">
            <h4 className="font-semibold text-slate-800 mb-4">Vue d'ensemble</h4>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Élèves</span>
                <span className="font-medium">{students.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Classes</span>
                <span className="font-medium">{classes.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Enseignants</span>
                <span className="font-medium">{teachers.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Paiements</span>
                <span className="font-medium">{payments.length}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}