output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint"
  value       = module.rds.endpoint
  sensitive   = true
}

output "sqs_queue_url" {
  description = "SQS queue URL for event ingestion"
  value       = module.sqs.queue_url
}

output "sqs_dead_letter_queue_url" {
  description = "SQS dead-letter queue URL"
  value       = module.sqs.dead_letter_queue_url
}

output "ingestion_lambda_arn" {
  description = "ARN of the ingestion Lambda function"
  value       = module.lambda.ingestion_function_arn
}

output "processor_lambda_arn" {
  description = "ARN of the processor Lambda function"
  value       = module.lambda.processor_function_arn
}
