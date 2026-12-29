ALTER TABLE "sl_chat_to_crm_task" DROP CONSTRAINT "sl_chat_to_crm_task_consultation_task_id_sps_cm_task_id_fk";
--> statement-breakpoint
ALTER TABLE "sl_chat_to_crm_task" DROP CONSTRAINT "sl_chat_to_crm_task_memory_project_id_sl_thread_id_fk";
--> statement-breakpoint
ALTER TABLE "sl_chat_to_crm_task" DROP COLUMN "consultation_task_id";--> statement-breakpoint
ALTER TABLE "sl_chat_to_crm_task" DROP COLUMN "memory_project_id";