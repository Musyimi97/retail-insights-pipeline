output "ingestion_function_arn" {
  value = aws_lambda_function.ingestion.arn
}

output "processor_function_arn" {
  value = aws_lambda_function.processor.arn
}
