"""
S3 / Object Storage client helper using boto3.
Supports AWS S3, MinIO, LocalStack, and other S3-compatible stores.
Generates secure presigned upload and download URLs.
"""
import logging
from typing import Optional, Dict, Any
import boto3
from botocore.client import Config
from botocore.exceptions import ClientError

from core.config import settings

logger = logging.getLogger(__name__)


def get_s3_client():
    config_kwargs: Dict[str, Any] = {"signature_version": "s3v4"}
    if settings.S3_ENDPOINT_URL:
        config_kwargs["s3"] = {"addressing_style": "path"}

    kwargs: Dict[str, Any] = {
        "region_name": settings.S3_REGION_NAME,
        "config": Config(**config_kwargs),
    }
    if settings.S3_ACCESS_KEY_ID and settings.S3_SECRET_ACCESS_KEY:
        kwargs["aws_access_key_id"] = settings.S3_ACCESS_KEY_ID
        kwargs["aws_secret_access_key"] = settings.S3_SECRET_ACCESS_KEY
    if settings.S3_ENDPOINT_URL:
        kwargs["endpoint_url"] = settings.S3_ENDPOINT_URL
    elif settings.S3_REGION_NAME:
        kwargs["endpoint_url"] = f"https://s3.{settings.S3_REGION_NAME}.amazonaws.com"
    return boto3.client("s3", **kwargs)


def upload_s3_bytes(
    object_key: str,
    data: bytes,
    content_type: str,
    bucket_name: Optional[str] = None,
) -> str:
    """Uploads raw bytes directly to S3."""
    bucket = bucket_name or settings.S3_BUCKET_NAME
    client = get_s3_client()
    try:
        client.put_object(
            Bucket=bucket,
            Key=object_key,
            Body=data,
            ContentType=content_type,
        )
        return object_key
    except ClientError as e:
        logger.exception("S3 upload failed for key %s", object_key)
        raise e


def generate_presigned_upload_url(
    object_key: str,
    content_type: str,
    bucket_name: Optional[str] = None,
    expiration_sec: Optional[int] = None,
) -> str:
    """
    Generates a presigned PUT URL for secure, direct-to-S3 client uploads.
    """
    bucket = bucket_name or settings.S3_BUCKET_NAME
    expiration = expiration_sec or settings.S3_PRESIGNED_EXPIRATION_SEC
    client = get_s3_client()
    try:
        url = client.generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": bucket,
                "Key": object_key,
                "ContentType": content_type,
            },
            ExpiresIn=expiration,
            HttpMethod="PUT",
        )
        return url
    except ClientError as e:
        logger.exception("Failed to generate presigned upload URL for key %s", object_key)
        raise e


def generate_presigned_download_url(
    object_key: str,
    bucket_name: Optional[str] = None,
    expiration_sec: Optional[int] = None,
    response_content_disposition: Optional[str] = None,
) -> str:
    """
    Generates a presigned GET URL for secure, temporary downloads.
    """
    bucket = bucket_name or settings.S3_BUCKET_NAME
    expiration = expiration_sec or settings.S3_PRESIGNED_EXPIRATION_SEC
    client = get_s3_client()
    params: Dict[str, Any] = {
        "Bucket": bucket,
        "Key": object_key,
    }
    if response_content_disposition:
        params["ResponseContentDisposition"] = response_content_disposition

    try:
        url = client.generate_presigned_url(
            ClientMethod="get_object",
            Params=params,
            ExpiresIn=expiration,
            HttpMethod="GET",
        )
        return url
    except ClientError as e:
        logger.exception("Failed to generate presigned download URL for key %s", object_key)
        raise e


def delete_s3_object(object_key: str, bucket_name: Optional[str] = None) -> bool:
    """
    Deletes an object from the S3 bucket.
    """
    bucket = bucket_name or settings.S3_BUCKET_NAME
    client = get_s3_client()
    try:
        client.delete_object(Bucket=bucket, Key=object_key)
        return True
    except ClientError:
        logger.exception("Failed to delete S3 object %s", object_key)
        return False
