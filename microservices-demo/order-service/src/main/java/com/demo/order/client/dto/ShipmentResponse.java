package com.demo.order.client.dto;

public record ShipmentResponse(boolean success, String status, String trackingNumber, String message) {
}
