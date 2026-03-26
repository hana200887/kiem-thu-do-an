package com.demo.order.service;

import com.demo.order.client.dto.ApiResponse;
import com.demo.order.client.dto.CreateShipmentRequest;
import com.demo.order.client.dto.PaymentRequest;
import com.demo.order.client.dto.PaymentResponse;
import com.demo.order.client.dto.ShipmentResponse;
import com.demo.order.client.dto.StockActionRequest;
import com.demo.order.dto.CreateOrderRequest;
import com.demo.order.dto.OrderItemRequest;
import com.demo.order.dto.OrderResponse;
import com.demo.order.entity.OrderEntity;
import com.demo.order.entity.OrderItem;
import com.demo.order.repository.OrderRepository;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpEntity;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

@Service
public class OrderDomainService {

    private static final String INVENTORY_BASE_URL = "http://localhost:8082/api/inventory";
    private static final String PAYMENT_BASE_URL = "http://localhost:8083/api/payments";
    private static final String SHIPPING_BASE_URL = "http://localhost:8084/api/shipping";

    private final OrderRepository orderRepository;
    private final RestTemplate restTemplate;

    public OrderDomainService(OrderRepository orderRepository, RestTemplate restTemplate) {
        this.orderRepository = orderRepository;
        this.restTemplate = restTemplate;
    }

    public OrderResponse createOrder(CreateOrderRequest request) {
        OrderEntity order = new OrderEntity();
        order.setCustomerName(request.customerName());
        order.setShippingAddress(request.shippingAddress());
        order.setStatus("PENDING");
        order.setTotalAmount(calculateTotal(request.items()));

        for (OrderItemRequest itemRequest : request.items()) {
            OrderItem item = new OrderItem();
            item.setSku(itemRequest.sku());
            item.setQuantity(itemRequest.quantity());
            item.setPrice(itemRequest.price());
            order.addItem(item);
        }

        order = orderRepository.save(order);

        StockActionRequest stockActionRequest = new StockActionRequest(
                order.getId(),
                request.items().stream()
                        .map(i -> new com.demo.order.client.dto.StockItemRequest(i.sku(), i.quantity()))
                        .toList()
        );

        try {
            reserveStock(stockActionRequest);
        } catch (Exception ex) {
            order.setStatus("STOCK_REJECTED");
            orderRepository.save(order);
            return new OrderResponse(order.getId(), order.getStatus(), order.getTotalAmount(), null, ex.getMessage());
        }

        PaymentResponse paymentResponse;
        try {
            paymentResponse = pay(order.getId(), order.getTotalAmount(), request.forcePaymentFail());
        } catch (Exception ex) {
            releaseStock(stockActionRequest);
            order.setStatus("PAYMENT_ERROR");
            orderRepository.save(order);
            return new OrderResponse(order.getId(), order.getStatus(), order.getTotalAmount(), null, ex.getMessage());
        }

        if (paymentResponse == null || !paymentResponse.success()) {
            releaseStock(stockActionRequest);
            order.setStatus("PAYMENT_FAILED");
            orderRepository.save(order);
            String message = paymentResponse == null ? "Payment response is empty" : paymentResponse.message();
            return new OrderResponse(order.getId(), order.getStatus(), order.getTotalAmount(), null, message);
        }

        try {
            ShipmentResponse shipmentResponse = createShipment(order.getId(), request.shippingAddress());
            order.setStatus("COMPLETED");
            orderRepository.save(order);
            return new OrderResponse(
                    order.getId(),
                    order.getStatus(),
                    order.getTotalAmount(),
                    shipmentResponse == null ? null : shipmentResponse.trackingNumber(),
                    "Order completed successfully"
            );
        } catch (Exception ex) {
            releaseStock(stockActionRequest);
            order.setStatus("SHIPPING_FAILED");
            orderRepository.save(order);
            return new OrderResponse(order.getId(), order.getStatus(), order.getTotalAmount(), null, ex.getMessage());
        }
    }

    private BigDecimal calculateTotal(List<OrderItemRequest> items) {
        return items.stream()
                .map(i -> i.price().multiply(BigDecimal.valueOf(i.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private void reserveStock(StockActionRequest request) {
        ResponseEntity<ApiResponse> response = restTemplate.postForEntity(
                INVENTORY_BASE_URL + "/reserve",
                new HttpEntity<>(request),
                ApiResponse.class
        );
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null || !response.getBody().success()) {
            throw new IllegalStateException("Reserve stock failed");
        }
    }

    private void releaseStock(StockActionRequest request) {
        try {
            restTemplate.postForEntity(INVENTORY_BASE_URL + "/release", new HttpEntity<>(request), ApiResponse.class);
        } catch (RestClientException ignored) {
            // Best-effort compensation in demo scope.
        }
    }

    private PaymentResponse pay(Long orderId, BigDecimal amount, boolean forceFail) {
        return restTemplate.postForObject(
                PAYMENT_BASE_URL + "/pay",
                new HttpEntity<>(new PaymentRequest(orderId, amount, forceFail)),
                PaymentResponse.class
        );
    }

    private ShipmentResponse createShipment(Long orderId, String address) {
        return restTemplate.postForObject(
                SHIPPING_BASE_URL + "/shipments",
                new HttpEntity<>(new CreateShipmentRequest(orderId, address)),
                ShipmentResponse.class
        );
    }
}
