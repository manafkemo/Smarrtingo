use crate::models::{AiAssistantResponse, AiSettings, AiSuggestedTask, EmergencyActionResult};

/// Local deterministic task breakdown & Emergency Execution Coach.
/// In-app external LLM calls are intentionally disabled; external AI agents
/// connect via Smarttingo's multi-tenant MCP server instead.
pub async fn run_ai_assistant(
    prompt_text: &str,
    _tasks_summary: &str,
    _ai: &AiSettings,
) -> AiAssistantResponse {
    local_template_breakdown(prompt_text)
}

pub async fn run_emergency_coach(
    stuck_on: Option<&str>,
    task_titles: &[String],
    _ai: &AiSettings,
) -> EmergencyActionResult {
    let input = stuck_on.unwrap_or("").trim();
    if !input.is_empty() {
        EmergencyActionResult {
            action: format!(
                "Write down the very first 2-minute step for \"{input}\" and execute only that."
            ),
            duration: "5 minutes".into(),
            minutes: 5,
        }
    } else if let Some(first_task) = task_titles.first() {
        EmergencyActionResult {
            action: format!(
                "Open what you need for \"{first_task}\" and work on it without switching tabs for 5 minutes."
            ),
            duration: "5 minutes".into(),
            minutes: 5,
        }
    } else {
        EmergencyActionResult {
            action: "Drink a glass of water, clear your desk surface, and pick one task title."
                .into(),
            duration: "5 minutes".into(),
            minutes: 5,
        }
    }
}

fn local_template_breakdown(goal: &str) -> AiAssistantResponse {
    let cleaned = goal.trim();
    let short_goal = if cleaned.len() > 60 {
        format!("{}...", &cleaned[..57])
    } else {
        cleaned.to_string()
    };

    AiAssistantResponse {
        reply: format!(
            "Created a structured 3-step template for \"{short_goal}\". For live AI planning, connect your favorite AI agent via the top MCP button."
        ),
        suggested_tasks: vec![
            AiSuggestedTask {
                title: format!("Define scope & resources: {short_goal}"),
                description: "Clarify exact deliverable, constraints, and gather references.".into(),
                priority: 2,
                subtasks: vec![
                    "List 3 key outcomes".into(),
                    "Gather required links or files".into(),
                ],
            },
            AiSuggestedTask {
                title: format!("Build core milestone: {short_goal}"),
                description: "Execute the primary 25-minute focus sprint on the core piece.".into(),
                priority: 3,
                subtasks: vec![
                    "Complete rough first draft".into(),
                    "Verify core requirements".into(),
                ],
            },
            AiSuggestedTask {
                title: format!("Review & finalize: {short_goal}"),
                description: "Polish details, verify edge cases, and mark done.".into(),
                priority: 1,
                subtasks: vec!["Run final checklist".into()],
            },
        ],
    }
}
