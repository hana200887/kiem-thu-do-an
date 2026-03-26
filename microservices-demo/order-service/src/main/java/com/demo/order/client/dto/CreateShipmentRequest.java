package com.demo.order.client.dto;

public record CreateShipmentRequest(Long orderId, String address) {
}
